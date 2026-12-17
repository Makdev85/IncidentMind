import re
from urllib.parse import quote, quote_plus

from config import settings

_secrets = {
    variant
    for key in (
        settings.postgres_password,
        settings.hindsight_api_key,
    )
    if (value := key.get_secret_value())
    for variant in (value, quote(value, safe=""), quote_plus(value))
}
_patterns = [
    r"-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?(?:-----END [^-]*PRIVATE KEY-----|\Z)",
    r"\b[\w+.-]+://[^\s/]+@",
    r"""(?i)(?<![\w-])["']?(?:[\w-]*(?:password|passwd|pwd|secret|token|api[_-]?key|authorization|cookie|credential)[\w-]*)["']?\s*[:=]\s*[^\r\n]*""",
    r"(?i)\b(?:Bearer|Basic)\s+\S+",
    r"\b(?:gsk_|sk-|gh[pousr]_|AKIA|eyJ)[\w./+=-]{10,}",
]


def redact(text: str) -> str:
    for secret in sorted(_secrets, key=len, reverse=True):
        text = text.replace(secret, "[redacted]")
    for pattern in _patterns:
        text = re.sub(pattern, "[redacted]", text)
    return text

