from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import defer, selectinload

import services
from database import Session
from models import Incident
from schemas import Detail, Report, Summary, Verification

router = APIRouter(prefix="/api/incidents")


def require(case):
    if case is None:
        raise HTTPException(404, "Incident not found.")
    return case


def active(session, incident_id):
    case = require(session.get(Incident, incident_id, with_for_update=True))
    if case.resolved_at:
        raise HTTPException(409, "Already resolved. Refresh the incident.")
    return case


@router.get("", response_model=list[Summary])
def incidents():
    with Session() as session:
        query = (
            select(Incident)
            .options(
                defer(Incident.logs),
                defer(Incident.description),
                defer(Incident.resolution),
                defer(Incident.failed_attempts),
                defer(Incident.root_cause),
            )
            .order_by(Incident.id.desc())
        )
        return session.scalars(query).all()


@router.get("/{incident_id}", response_model=Detail)
def detail(incident_id: int):
    with Session() as session:
        return require(
            session.get(
                Incident, incident_id, options=[selectinload(Incident.investigations)]
            )
        )


@router.post("", response_model=Detail, status_code=201)
def submit(report: Report):
    with Session.begin() as session:
        case = Incident(**report.model_dump())
        session.add(case)
    return detail(case.id)


@router.post("/{incident_id}/investigate", response_model=Detail)
def investigate(incident_id: int):
    with Session.begin() as session:
        snapshot = active(session, incident_id)
    # Keep network waits outside transactions and recheck resolution under lock.
    run = services.investigate(snapshot)
    with Session.begin() as session:
        case = active(session, incident_id)
        if run.analysis:
            case.status = "Investigating"
        session.add(run)
    return detail(incident_id)


@router.post("/{incident_id}/resolve", response_model=Detail)
def resolve(incident_id: int, verification: Verification):
    with Session.begin() as session:
        case = active(session, incident_id)
        case.status = "Resolved"
        case.resolved_at = datetime.now(timezone.utc)
        for field, value in verification.model_dump(exclude={"verified"}).items():
            setattr(case, field, value)
    return sync(incident_id)


@router.post("/{incident_id}/retain", response_model=Detail)
def sync(incident_id: int):
    with Session() as session:
        case = require(session.get(Incident, incident_id))
        if not case.resolved_at:
            raise HTTPException(409, "Verify and resolve this incident first.")
    if not case.retained:
        try:
            saved = services.retain(case)
        except Exception:
            saved = False
        if saved:
            with Session.begin() as session:
                session.get(Incident, incident_id).retained = True
    return detail(incident_id)
