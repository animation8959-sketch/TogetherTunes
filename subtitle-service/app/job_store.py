"""Thread-safe in-memory job progress tracker with persistent JSON export."""
from __future__ import annotations

import threading
import time
import uuid
from typing import Any, Dict, Optional


class JobStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._jobs: Dict[str, Dict[str, Any]] = {}

    def create(self, track_id: str, job_type: str = "subtitle_generate") -> Dict[str, Any]:
        now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        job = {
            "id": str(uuid.uuid4()),
            "type": job_type,
            "trackId": track_id,
            "status": "queued",
            "progress": 0,
            "message": "Queued for subtitle generation",
            "error": None,
            "result": None,
            "createdAt": now,
            "updatedAt": now,
        }
        with self._lock:
            self._jobs[job["id"]] = job
        return dict(job)

    def update(
        self,
        job_id: str,
        *,
        status: Optional[str] = None,
        progress: Optional[int] = None,
        message: Optional[str] = None,
        error: Optional[str] = None,
        result: Optional[Dict[str, Any]] = None,
    ) -> Optional[Dict[str, Any]]:
        with self._lock:
            job = self._jobs.get(job_id)
            if not job:
                return None
            if status is not None:
                job["status"] = status
            if progress is not None:
                job["progress"] = max(0, min(100, int(progress)))
            if message is not None:
                job["message"] = message
            if error is not None:
                job["error"] = error
            if result is not None:
                job["result"] = result
            job["updatedAt"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
            return dict(job)

    def get(self, job_id: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            job = self._jobs.get(job_id)
            return dict(job) if job else None

    def find_active_for_track(self, track_id: str) -> Optional[Dict[str, Any]]:
        """Prevents duplicate in-flight Whisper GPU jobs for the same track."""
        with self._lock:
            for job in self._jobs.values():
                if job["trackId"] == track_id and job["status"] in ("queued", "active"):
                    return dict(job)
        return None
