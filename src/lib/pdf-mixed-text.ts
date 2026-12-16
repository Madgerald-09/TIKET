import type { Color, PDFFont, PDFPage, Rotation } from "pdf-lib";

type GlyphFont = { hasGlyphForCodePoint(codePoint: number): boolean };

type MixedTextOptions = {
  x: number;
  y: number;
  size: number;
  latinFont: PDFFont;
  ethiopicFont: PDFFont;
  glyphFont: GlyphFont;
  color: Color;
  maxWidth?: number;
  rotate?: Rotation;
};

/** Draw text with Noto Sans Ethiopic for Ethiopic glyphs and Helvetica for Latin. */
export function drawMixedPdfText(page: PDFPage, value: string, options: MixedTextOptions) {
  type Run = { text: string; font: PDFFont };
  const runs: Run[] = [];
  for (const character of value) {
    const codePoint = character.codePointAt(0)!;
    const useEthiopic = options.glyphFont.hasGlyphForCodePoint(codePoint);
    const font = useEthiopic ? options.ethiopicFont : options.latinFont;
    let safeCharacter = character;
    try {
      font.encodeText(character);
    } catch {
      safeCharacter = "?";
    }
    const last = runs[runs.length - 1];
    if (last?.font === font) last.text += safeCharacter;
    else runs.push({ text: safeCharacter, font });
  }

  const widthAt = (size: number) => runs.reduce((sum, run) => sum + run.font.widthOfTextAtSize(run.text, size), 0);
  const size = options.maxWidth && widthAt(options.size) > options.maxWidth
    ? Math.max(3, options.size * options.maxWidth / widthAt(options.size))
    : options.size;
  let x = options.x;
  for (const run of runs) {
    page.drawText(run.text, {
      x,
      y: options.y,
      size,
      font: run.font,
      color: options.color,
      ...(options.rotate ? { rotate: options.rotate } : {}),
    });
    x += run.font.widthOfTextAtSize(run.text, size);
  }
}
