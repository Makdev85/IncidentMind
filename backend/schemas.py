from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

from security import redact


def clean(value):
    if isinstance(value, str):
        if "\x00" in value:
            raise ValueError("Invalid character")
        return redact(value.strip())
    return value


def bounded(limit, minimum=1):
    return Annotated[
        str,
        StringConstraints(min_length=minimum, max_length=limit),
        BeforeValidator(clean),
    ]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class Report(Input):
    title: bounded(150)
    severity: Literal["Critical", "High", "Medium", "Low"]
    services: list[bounded(80)] = Field(min_length=1, max_length=20)
    description: bounded(6000)
    logs: bounded(16000, 0) = ""


class Verification(Input):
    verified: Literal[True]
    root_cause: bounded(3000)
    failed_attempts: bounded(3000, 0) = ""
    resolution: bounded(4000)


class Analysis(Input):
    summary: bounded(2500)
    hypotheses: list[bounded(1500)] = Field(min_length=1, max_length=8)
    steps: list[bounded(1500)] = Field(min_length=1, max_length=12)


class Run(BaseModel):
    id: int
    created_at: datetime
    memories: list[dict[str, str]]
    warnings: list[str]
    analysis: Analysis | None


class Summary(BaseModel):
    id: int
    title: str
    severity: str
    services: list[str]
    status: str
    created_at: datetime
    retained: bool


class Detail(Summary):
    description: str
    logs: str
    resolved_at: datetime | None
    root_cause: str | None
    failed_attempts: str | None
    resolution: str | None
    investigations: list[Run]
