import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { websiteHref } from "@/lib/website-url";
import { WebsiteFieldControl } from "@/components/views/website-field-control";

describe("Website field destinations", () => {
  it("preserves document paths, query parameters and fragments", () => {
    const address = "https://docs.example.com/document/d/123/edit?tab=t.0#heading=h.test";
    expect(websiteHref(address)).toBe(address);
    expect(websiteHref(" www.example.com/docs?a=1&b=2 ")).toBe("https://www.example.com/docs?a=1&b=2");
    expect(websiteHref("http://intranet/docs")).toBe("http://intranet/docs");
  });

  it("rejects executable schemes, credentials, malformed URLs and non-URL text", () => {
    for (const value of ["javascript:alert(1)", "data:text/html,test", "file:///etc/passwd", "mailto:a@b.com", "//example.com", "https://", "https://user:password@example.com", "not a URL", "just-text", "https://example.com\npath", null, {}, 12]) {
      expect(websiteHref(value)).toBeNull();
    }
  });
});

describe("Website field presentation", () => {
  it("offers a real new-tab link and Copy to read-only users without Edit", () => {
    const html = renderToStaticMarkup(createElement(WebsiteFieldControl, { name: "Document", value: "https://example.com/document", readOnly: true }));
    expect(html).toContain('href="https://example.com/document"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("Copiar enlace de Document");
    expect(html).not.toContain("Editar enlace de Document");
  });

  it("separates editing from navigation and offers Add for empty editable values", () => {
    const onChange = () => {};
    const html = renderToStaticMarkup(createElement(WebsiteFieldControl, { name: "Document", value: "https://example.com", onChange }));
    expect(html).toContain("Editar enlace de Document");
    expect(html).toContain("<a ");
    const empty = renderToStaticMarkup(createElement(WebsiteFieldControl, { name: "Document", value: null, onChange }));
    expect(empty).toContain("Agregar enlace de Document");
    expect(empty).not.toContain("<a ");
  });

  it("keeps malformed imported content visible but never makes it a link", () => {
    const html = renderToStaticMarkup(createElement(WebsiteFieldControl, { name: "Document", value: "javascript:alert(1)", onChange: () => {} }));
    expect(html).toContain("javascript:alert(1)");
    expect(html).not.toContain("<a ");
    expect(html).toContain("Editar enlace de Document");
  });
});
