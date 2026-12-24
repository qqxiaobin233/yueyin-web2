#!/usr/bin/env python3
"""Package the web1 Vite dist directory and publish it to a private OSS bucket."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import sys
import tarfile
import tempfile
import time
from pathlib import Path
from typing import Dict, Iterable
from urllib.parse import urlsplit


CHANNEL_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{1,31}$")
RELEASE_RE = re.compile(r"^[A-Za-z0-9._-]{4,96}$")


def env(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        raise RuntimeError(f"Missing required environment variable: {name}")
    return value


def normalize_endpoint(value: str) -> str:
    endpoint = value.strip().rstrip("/")
    if "://" not in endpoint:
        endpoint = f"https://{endpoint}"
    parsed = urlsplit(endpoint)
    if parsed.scheme.lower() != "https" or not parsed.netloc:
        raise RuntimeError("OSS_ENDPOINT must be a valid HTTPS endpoint")
    return f"https://{parsed.netloc}"


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def iter_dist_files(dist: Path) -> Iterable[Path]:
    for path in sorted(dist.rglob("*")):
        if path.is_symlink():
            raise RuntimeError(f"Symlinks are not allowed in dist: {path}")
        if path.is_file():
            yield path


def create_archive(dist: Path, archive_path: Path) -> int:
    if not dist.is_dir():
        raise RuntimeError(f"Build directory does not exist: {dist}")
    if not (dist / "index.html").is_file():
        raise RuntimeError(f"Build output is missing index.html: {dist / 'index.html'}")

    file_count = 0
    with tarfile.open(archive_path, "w:gz", compresslevel=9) as archive:
        for path in iter_dist_files(dist):
            relative = path.relative_to(dist).as_posix()
            info = archive.gettarinfo(str(path), arcname=relative)
            info.uid = 0
            info.gid = 0
            info.uname = ""
            info.gname = ""
            info.mtime = 0
            info.mode = 0o755 if os.access(path, os.X_OK) else 0o644
            with path.open("rb") as source:
                archive.addfile(info, source)
            file_count += 1

    if file_count == 0:
        raise RuntimeError("dist does not contain any files")
    return file_count


def put_bytes_with_retry(
    bucket, key: str, body: bytes, headers: Dict[str, str]
) -> None:
    last_error = None
    for attempt in range(1, 4):
        try:
            bucket.put_object(key, body, headers=headers)
            return
        except Exception as exc:  # OSS SDK exception hierarchy varies by version.
            last_error = exc
            if attempt < 3:
                time.sleep(2 * attempt)
    raise RuntimeError(f"OSS upload failed for {key}: {last_error}") from last_error


def put_file_with_retry(
    bucket, key: str, path: Path, headers: Dict[str, str]
) -> None:
    last_error = None
    for attempt in range(1, 4):
        try:
            bucket.put_object_from_file(key, str(path), headers=headers)
            return
        except Exception as exc:  # OSS SDK exception hierarchy varies by version.
            last_error = exc
            if attempt < 3:
                time.sleep(2 * attempt)
    raise RuntimeError(f"OSS upload failed for {key}: {last_error}") from last_error


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dist", required=True, type=Path)
    parser.add_argument("--channel", required=True)
    parser.add_argument("--release-id", required=True)
    args = parser.parse_args()

    channel = args.channel.strip()
    release_id = args.release_id.strip()
    if not CHANNEL_RE.fullmatch(channel):
        raise RuntimeError(f"Invalid release channel: {channel!r}")
    if not RELEASE_RE.fullmatch(release_id):
        raise RuntimeError(f"Invalid release id: {release_id!r}")

    dist = args.dist.resolve()
    with tempfile.TemporaryDirectory(prefix=f"{channel}-release-") as temp_dir:
        archive_path = Path(temp_dir) / f"{release_id}.tar.gz"
        file_count = create_archive(dist, archive_path)
        sha256 = sha256_file(archive_path)
        size = archive_path.stat().st_size

        archive_key = f"{channel}/releases/{release_id}.tar.gz"
        manifest_key = f"{channel}/latest.json"
        commit = os.environ.get("GITHUB_SHA", "").strip()
        run_id = os.environ.get("GITHUB_RUN_ID", "").strip()
        repository = os.environ.get("GITHUB_REPOSITORY", "").strip()
        manifest = {
            "schema": 1,
            "channel": channel,
            "release": release_id,
            "archiveKey": archive_key,
            "sha256": sha256,
            "size": size,
            "fileCount": file_count,
            "commit": commit,
            "runId": run_id,
            "repository": repository,
            "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        }
        manifest_bytes = json.dumps(
            manifest, ensure_ascii=True, indent=2, sort_keys=True
        ).encode("utf-8") + b"\n"

        print(
            f"Prepared {channel} release {release_id}: "
            f"{file_count} files, {size} bytes, sha256={sha256}"
        )

        import oss2  # Imported only after all local packaging has succeeded.

        endpoint = normalize_endpoint(env("OSS_ENDPOINT"))
        bucket_name = env("OSS_BUCKET")
        access_key_id = env("OSS_UPLOAD_ACCESS_KEY_ID")
        access_key_secret = env("OSS_UPLOAD_ACCESS_KEY_SECRET")

        auth = oss2.AuthV4(access_key_id, access_key_secret)
        bucket = oss2.Bucket(auth, endpoint, bucket_name, region="cn-shenzhen")

        # Upload the immutable archive first. latest.json is the final commit point.
        put_file_with_retry(
            bucket,
            archive_key,
            archive_path,
            {
                "Content-Type": "application/gzip",
                "Cache-Control": "no-store",
            },
        )
        put_bytes_with_retry(
            bucket,
            manifest_key,
            manifest_bytes,
            {
                "Content-Type": "application/json",
                "Cache-Control": "no-store",
            },
        )

        print(f"Published archive: {archive_key}")
        print(f"Published manifest: {manifest_key}")
        print(json.dumps(manifest, ensure_ascii=True, sort_keys=True))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        sys.exit(1)
