import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,it,expect} from 'vitest';
import {LinkedText} from '@/components/ui/linked-text';
const render=(text:string)=>renderToStaticMarkup(createElement(LinkedText,{text}));
describe('clickable AI text',()=>{
 it('opens real URLs in another tab with safe rel attributes, preserving surrounding text',()=>{
  const html=render('Resultado:\nhttps://example.com/report?q=1&lang=es. Listo.');
  expect(html).toContain('Resultado:\n');expect(html).toContain('href="https://example.com/report?q=1&amp;lang=es"');expect(html).toContain('target="_blank"');expect(html).toContain('rel="noopener noreferrer nofollow"');expect(html).toContain('</a>. Listo.');
 });
 it('links multiple URLs, bare domains and URLs inside Markdown-style output',()=>{
  const html=render('[Informe](https://example.com/report) y www.example.org/resumen');expect(html.match(/<a /g)).toHaveLength(2);expect(html).toContain('href="https://www.example.org/resumen"');
 });
 it('escapes model-generated HTML and does not activate executable link schemes',()=>{
  const html=render('<script>alert(1)</script> javascript:alert(2) data:text/html,<img src=x onerror=alert(3)>');expect(html).not.toContain('<script>');expect(html).not.toContain('<img');expect(html).not.toContain('<a ');expect(html).toContain('&lt;script&gt;');
 });
 it('preserves ordinary text, newlines and an empty result',()=>{expect(render('Texto\nSin enlaces')).toBe('Texto\nSin enlaces');expect(render('')).toBe('');});
});
