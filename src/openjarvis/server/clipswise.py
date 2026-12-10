"""Chat integration with the operator's configured Clipswise instance."""
import os
import re
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/clipswise")
COOKIE = "clipswise_session"


class Login(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=128, repr=False)


class ClipRequest(BaseModel):
    url: str = Field(max_length=2048, pattern=r"^https://\S+$")
    count: int = Field(default=3, ge=1, le=10)
    seconds: int | None = Field(default=None, ge=5, le=120)
    english_captions: bool = False


def origin():
    value = os.environ.get("CLIPSWISE_URL", "").strip().rstrip("/")
    parsed = urlsplit(value)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment:
        raise HTTPException(503, "Set CLIPSWISE_URL to your Clipswise HTTPS homepage and restart OpenJarvis.")
    return value


async def request(method, path, token=None, payload=None):
    base = origin()
    cookies = {}
    if token is not None:
        if not re.fullmatch(r"[\w-]{20,128}", token, re.ASCII):
            raise HTTPException(401, "Connect your Clipswise account.")
        cookies[COOKIE] = token
    try:
        async with httpx.AsyncClient(base_url=base, cookies=cookies, follow_redirects=False, timeout=30) as client:
            response = await client.request(method, path, json=payload, headers={"Origin": base})
    except httpx.RequestError as exc:
        raise HTTPException(502, "Clipswise is unreachable. Check your website address and try again.") from exc
    if response.is_success:
        try:
            return response, response.json()
        except ValueError as exc:
            raise HTTPException(502, "This address did not return a Clipswise API response.") from exc
    errors = {
        400: "Clipswise rejected the request. Check the video link or account details.",
        401: "Sign in to Clipswise again with a valid email and password.",
        403: "Clipswise refused access to this project.",
        404: "Clipswise could not find the project or API endpoint.",
        429: "Clipswise is busy. Try again shortly.",
    }
    raise HTTPException(response.status_code if response.status_code in errors else 502,
                        errors.get(response.status_code, "Clipswise could not complete the request."))


@router.get("/config")
def config():
    return {"origin": origin()}


@router.post("/session")
async def login(body: Login):
    response, _ = await request("POST", "/api/account/login", payload=body.model_dump())
    if token := response.cookies.get(COOKIE):
        return {"session": token}
    raise HTTPException(502, "Clipswise did not start a session.")


@router.post("/jobs")
async def create(body: ClipRequest, x_clipswise_session: str = Header(default="")):
    payload = {"url": body.url, "count": body.count, "subLang": "en" if body.english_captions else "same"}
    if body.seconds:
        lower = max(1, body.seconds - 2)
        upper = min(120, body.seconds + 2)
        payload["length"] = f"{lower}-{upper}"
    _, job = await request("POST", "/api/jobs", token=x_clipswise_session, payload=payload)
    if not isinstance(job, dict) or not re.fullmatch(r"[a-f0-9]{12}", str(job.get("id", ""))):
        raise HTTPException(502, "Clipswise returned an invalid project ID.")
    return {"id": job["id"]}


@router.get("/jobs/{job_id}")
async def status(job_id: str, x_clipswise_session: str = Header(default="")):
    if not re.fullmatch(r"[a-f0-9]{12}", job_id):
        raise HTTPException(400, "Enter a valid Clipswise project ID.")
    _, job = await request("GET", f"/api/jobs/{job_id}", token=x_clipswise_session)
    if not isinstance(job, dict):
        raise HTTPException(502, "Clipswise returned an invalid project.")
    pattern = rf"/files/{job_id}/clip[0-9]+(?:-[a-f0-9]{{12}})?\.(?:mp4|srt)"
    links = []
    for clip in job.get("clips") or []:
        if not isinstance(clip, dict):
            continue
        links.append({
            field: origin() + path for field in ("downloadUrl", "srtUrl")
            if isinstance(path := clip.get(field), str) and re.fullmatch(pattern, path)
        })
    return {"status": job.get("status"), "stage": job.get("stage"), "pct": job.get("pct"),
            "clips": links}
