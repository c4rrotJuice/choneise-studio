import { jsPDF } from "jspdf"
import { asBlob } from "html-docx-js-typescript"
import type { JSONContent } from "@tiptap/core"

export type ExportLine = { description: string; amount: string }

export function contentToText(content: JSONContent | null | undefined): string {
  if (!content) return ""
  const current = content.text ?? ""
  const children = (content.content ?? []).map(contentToText).join("")
  const suffix = ["paragraph", "heading", "blockquote", "listItem"].includes(content.type ?? "") ? "\n" : ""
  return current + children + suffix
}

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;")
}

export function contentToHtml(node: JSONContent | null | undefined): string {
  if (!node) return ""
  if (node.type === "text") {
    let text = escapeHtml(node.text ?? "")
    for (const mark of node.marks ?? []) {
      if (mark.type === "bold") text = `<strong>${text}</strong>`
      if (mark.type === "italic") text = `<em>${text}</em>`
      if (mark.type === "underline") text = `<u>${text}</u>`
      if (mark.type === "strike") text = `<s>${text}</s>`
      if (mark.type === "code") text = `<code>${text}</code>`
    }
    return text
  }
  const children = (node.content ?? []).map(contentToHtml).join("")
  switch (node.type) {
    case "doc": return children
    case "paragraph": return `<p>${children || "&nbsp;"}</p>`
    case "heading": return `<h${Math.min(6, Math.max(1, Number(node.attrs?.level ?? 2)))}>${children}</h${Math.min(6, Math.max(1, Number(node.attrs?.level ?? 2)))}>`
    case "bulletList": return `<ul>${children}</ul>`
    case "orderedList": return `<ol>${children}</ol>`
    case "listItem": return `<li>${children}</li>`
    case "blockquote": return `<blockquote>${children}</blockquote>`
    case "hardBreak": return "<br>"
    case "horizontalRule": return "<hr>"
    default: return children
  }
}

export function downloadPdf(title: string, content: JSONContent | null | undefined, lines: ExportLine[] = []) {
  const pdf = new jsPDF({ unit: "mm", format: "a4" })
  const margin = 18
  const bottom = 280
  const width = 174
  let y = 20
  pdf.setFont("helvetica", "bold")
  pdf.setFontSize(18)
  pdf.text(title, margin, y)
  y += 12
  pdf.setFont("helvetica", "normal")
  pdf.setFontSize(10)
  const blocks = [contentToText(content).trim(), ...lines.map((line) => `${line.description}    ${line.amount}`)].filter(Boolean)
  for (const block of blocks) {
    const wrapped = pdf.splitTextToSize(block, width) as string[]
    for (const line of wrapped) {
      if (y > bottom) { pdf.addPage(); y = 20 }
      pdf.text(line, margin, y)
      y += 5
    }
    y += 3
  }
  pdf.save(`${safeFilename(title)}.pdf`)
}

export async function downloadDocx(title: string, content: JSONContent | null | undefined, lines: ExportLine[] = []) {
  const lineHtml = lines.map((line) => `<tr><td>${escapeHtml(line.description)}</td><td>${escapeHtml(line.amount)}</td></tr>`).join("")
  const html = `<!doctype html><html><head><meta charset="utf-8"></head><body><h1>${escapeHtml(title)}</h1>${contentToHtml(content)}${lineHtml ? `<table><tbody>${lineHtml}</tbody></table>` : ""}</body></html>`
  const result = await asBlob(html)
  const blob = result instanceof Blob ? result : new Blob([new Uint8Array(result)])
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `${safeFilename(title)}.docx`
  link.click()
  URL.revokeObjectURL(url)
}

function safeFilename(value: string) {
  return value.trim().replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "") || "business-document"
}
