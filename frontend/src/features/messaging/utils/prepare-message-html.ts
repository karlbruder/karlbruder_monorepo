export function prepareMessageHtml(html: string, cidByUrl: ReadonlyMap<string, string>, namesByUrl: ReadonlyMap<string, string> = new Map()): string {
  const template = document.createElement("template");
  template.innerHTML = html;
  for (const element of template.content.querySelectorAll("img")) {
    const cid = cidByUrl.get(element.getAttribute("src") ?? "");
    if (cid) {
      if (!element.getAttribute("alt")) element.setAttribute("alt", namesByUrl.get(element.getAttribute("src") ?? "") ?? "Image");
      element.setAttribute("src", `cid:${cid}`);
    }
    else throw new Error("unsupported-image");
  }
  return template.innerHTML;
}
