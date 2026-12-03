/**
 * NFR-21 check: builds a .docx with the same code as the download button, from text that uses
 * every allowed formatting (headings, bold, italic, links, both list types, Turkish letters),
 * and writes it to docs/test-reports/nfr21-sample.docx so it can be opened in Word and Google Docs.
 * Run with `npm run test:docx`.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { blocksToDocx } from "@/lib/content/export";
import { htmlToBlocks } from "@/domain/html";

const html = `
<h2>Sipariş takibini otomatikleştirmek</h2>
<p>İzmir'deki KOBİ'ler için <strong>kalın</strong>, <em>italik</em> ve <strong><em>ikisi birden</em></strong> biçimler; ğüşıöç ĞÜŞİÖÇ.</p>
<h3>Neden önemli?</h3>
<ul><li>Stok hataları azalır</li><li>Müşteriler siparişini <a href="https://example.com/takip">takip eder</a></li></ul>
<ol><li>Mevcut süreci çıkarın</li><li>Otomasyon aracını seçin</li><li>Ekibi eğitin</li></ol>
<p>Son paragraf: uzun bir cümle ile satır kırılmalarının ve paragraf aralıklarının Word'de doğru görünüp görünmediğini kontrol ediyoruz.</p>`;

async function main() {
  const buffer = await blocksToDocx(htmlToBlocks(html), { title: "Sipariş takibini otomatikleştirmek", client: "Örnek Yazılım A.Ş." });
  mkdirSync("docs/test-reports", { recursive: true });
  writeFileSync("docs/test-reports/nfr21-sample.docx", buffer);
  console.log(`docs/test-reports/nfr21-sample.docx (${buffer.length} bytes)`);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
