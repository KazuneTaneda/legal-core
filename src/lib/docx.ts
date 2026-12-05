import "server-only";
import { Document, Packer, Paragraph, TextRun } from "docx";

export async function textToDocx(title: string, body: string): Promise<Buffer> {
  const paras = [
    new Paragraph({ children: [new TextRun({ text: title, bold: true, size: 32 })], spacing: { after: 300 } }),
    ...body.split("\n").map((line) => new Paragraph({ children: [new TextRun(line)] })),
  ];
  return Packer.toBuffer(new Document({ sections: [{ children: paras }] }));
}

/** {{変数}} の差し込み。未入力の変数はそのまま残し、抜け漏れが分かるようにする。 */
export function fillTemplate(body: string, vars: Record<string, string>) {
  return body.replace(/\{\{\s*([^}\s]+)\s*\}\}/g, (m, k) => (vars[k]?.trim() ? vars[k] : m));
}
export function templateVariables(body: string): string[] {
  return [...new Set([...body.matchAll(/\{\{\s*([^}\s]+)\s*\}\}/g)].map((m) => m[1]))];
}
