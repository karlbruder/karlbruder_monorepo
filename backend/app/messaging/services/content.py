"""Render announcement bodies as restricted HTML and readable plain text."""

import re
from html import escape
from html.parser import HTMLParser
from urllib.parse import urlsplit

import nh3

from app.messaging.schemas import PreviewRequest

_CID = re.compile(r"cid:messaging-([1-9][0-9]{0,9})@karlbruder\.com")
_BLOCK = {
    "blockquote", "div", "h1", "h2", "h3", "h4", "hr", "li", "ol", "p", "pre",
    "table", "tr", "ul",
}
_STYLE = {
    "color": r"#[0-9a-fA-F]{3,8}|[a-z]{3,20}|rgba?\([0-9.,% ]+\)",
    "background-color": r"#[0-9a-fA-F]{3,8}|[a-z]{3,20}|rgba?\([0-9.,% ]+\)",
    "font-family": r"[a-zA-Z0-9 ,'\"-]{1,120}",
    "font-size": r"[0-9.]+(?:px|pt|em|rem|%)|small|medium|large",
    "line-height": r"[0-9.]+(?:px|pt|em|rem|%)?|normal",
    "text-align": r"left|center|right",
    "font-weight": r"normal|bold|[1-9]00",
    "font-style": r"normal|italic",
    "text-decoration": r"none|underline|line-through",
    "max-width": r"[1-9][0-9]{0,2}px|100%",
}
_LENGTH = r"(?:0|auto|[0-9.]+(?:px|pt|em|rem|%))(?:\s+(?:0|auto|[0-9.]+(?:px|pt|em|rem|%))){0,3}"
for _name in ("width", "height", "min-width", "margin", "margin-top", "margin-right", "margin-bottom",
              "margin-left", "padding", "padding-top", "padding-right", "padding-bottom", "padding-left",
              "border-radius", "letter-spacing"):
    _STYLE[_name] = _LENGTH
_STYLE.update({"display": r"block|inline|inline-block|table|table-cell|none",
               "vertical-align": r"top|middle|bottom|baseline",
               "border-collapse": r"collapse|separate",
               "text-transform": r"none|uppercase|lowercase|capitalize",
               "list-style-type": r"disc|circle|square|decimal|lower-alpha|upper-alpha|lower-roman|upper-roman|none"})
for _name in ("border", "border-top", "border-right", "border-bottom", "border-left"):
    _STYLE[_name] = r"0|none|[0-9.]+px\s+(?:solid|dashed|dotted)\s+(?:#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\([0-9.,% ]+\))"


def _filter_allowed_attribute_value(tag: str, attribute: str, value: str) -> str | None:
    if attribute == "src":
        return value if tag == "img" and _CID.fullmatch(value) else None
    if attribute == "href":
        try:
            url = urlsplit(value)
        except ValueError:
            return None
        if (url.scheme == "https" and url.hostname and not url.username and not url.password) or (
            url.scheme == "mailto" and url.path
        ):
            return value
        return None
    if attribute == "style":
        parts = []
        for declaration in value.split(";"):
            name, _, val = declaration.partition(":")
            name, val = name.strip().lower(), val.strip().lower()
            if name in _STYLE and re.fullmatch(_STYLE[name], val):
                parts.append(f"{name}: {val}")
        return "; ".join(parts) or None
    if attribute in {"width", "height"}:
        return value if re.fullmatch(r"[0-9]{1,4}%?", value) else None
    if attribute in {"colspan", "rowspan", "cellpadding", "cellspacing", "border"}:
        return value if re.fullmatch(r"[0-9]{1,3}", value) else None
    if attribute in {"align", "valign"}:
        return value if value in {"left", "right", "center", "top", "middle", "bottom"} else None
    return value[:500]


_CLEANER = nh3.Cleaner(
    tags=_BLOCK | {
        "a", "b", "br", "caption", "code", "em", "i", "img", "s", "span", "strong", "sup",
        "tbody", "td", "th", "thead", "u",
    },
    clean_content_tags={"script", "style", "iframe", "svg", "math", "object", "template"},
    attributes={
        "*": {"style"},
        "a": {"href", "title"},
        "img": {"src", "alt", "width", "height"},
        "table": {"width", "height", "align", "cellpadding", "cellspacing", "border"},
        "td": {"width", "height", "align", "valign", "colspan", "rowspan"},
        "th": {"width", "height", "align", "valign", "colspan", "rowspan"},
    },
    attribute_filter=_filter_allowed_attribute_value,
    url_schemes={"https", "mailto", "cid"},
)


class _PlainText(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.inline_ids: list[int] = []
        self.links: list[str | None] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = dict(attrs)
        if tag == "img":
            source = _CID.fullmatch(values.get("src") or "")
            if source is None:
                raise ValueError("Inline images must be uploaded before review")
            file_id = int(source[1])
            if file_id not in self.inline_ids:
                self.inline_ids.append(file_id)
            self.parts.append(f' [{values.get("alt") or "Imagem"}] ')
        elif tag == "a":
            self.links.append(values.get("href"))
        elif tag == "li":
            self.parts.append("\n- ")
        elif tag in _BLOCK or tag == "br":
            self.parts.append("\n")

    def handle_endtag(self, tag: str) -> None:
        if tag in _BLOCK:
            self.parts.append("\n")
        elif tag == "a" and self.links:
            url = self.links.pop()
            if url:
                self.parts.append(f" ({url})")
        elif tag in {"td", "th"}:
            self.parts.append(" ")

    def handle_data(self, data: str) -> None:
        self.parts.append(data)

    def build_plain_text(self) -> str:
        return re.sub(r"\n{3,}", "\n\n", "".join(self.parts)).strip()


def render_rich_content(source: str) -> tuple[str, str, list[int]]:
    html = _CLEANER.clean(source)
    parser = _PlainText()
    parser.feed(html)
    parser.close()
    plain = parser.build_plain_text()
    if not plain:
        raise ValueError("Message body is required")
    if len(plain) > 100000 or len(html) > 200000:
        raise ValueError("Message body is too long")
    return plain, html, parser.inline_ids


def render_legacy_content(payload: PreviewRequest) -> tuple[str, str]:
    text_parts = []
    html_parts = []
    for paragraph in payload.paragraphs or []:
        text_parts.append("".join(run.text for run in paragraph.runs))
        runs = []
        for run in paragraph.runs:
            value = escape(run.text).replace("\n", "<br>")
            if run.bold:
                value = f"<strong>{value}</strong>"
            if run.italic:
                value = f"<em>{value}</em>"
            if run.size != "normal":
                size = "small" if run.size == "small" else "large"
                value = f'<span style="font-size: {size}">{value}</span>'
            runs.append(value)
        html_parts.append(f"<p>{''.join(runs)}</p>")
    plain = "\n\n".join(text_parts)
    if not plain.strip():
        raise ValueError("Message body is required")
    return plain, "".join(html_parts)
