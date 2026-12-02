const encoder = new TextEncoder();

function textFile(name: string, text: string, type = 'text/plain') {
  return new File([text], name, { type });
}

function proofPdf() {
  const streams = [
    `0.125 0.36 0.325 rg
48 725 10 10 re f
BT /F1 12 Tf 70 725 Td (AETHER DRIVE / DOCUMENT INDEX) Tj ET
BT /F1 38 Tf 48 650 Td (The Index) Tj ET
0.20 0.30 0.26 RG
48 620 m 540 620 l S
BT /F1 14 Tf 48 580 Td (A small collection of working notes and sample documents.) Tj
0 -24 Td (This two-page proof is a local fixture for the demo workspace.) Tj ET
BT /F1 11 Tf 48 58 Td (STUDIO COPY) Tj 434 0 Td (PAGE 01) Tj ET`,
    `0.125 0.36 0.325 rg
48 725 10 10 re f
BT /F1 12 Tf 70 725 Td (AETHER DRIVE / DOCUMENT INDEX) Tj ET
BT /F1 38 Tf 48 650 Td (File reference) Tj ET
0.20 0.30 0.26 RG
48 620 m 540 620 l S
BT /F1 14 Tf 48 580 Td (01   Field notes.txt) Tj
0 -34 Td (02   Workspace map.png) Tj
0 -34 Td (03   Index proof.pdf) Tj ET
BT /F1 11 Tf 48 58 Td (STUDIO COPY) Tj 434 0 Td (PAGE 02) Tj ET`,
  ];
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>',
    ...[5, 6].map(contents => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 588 780] /Resources << /Font << /F1 7 0 R >> >> /Contents ${contents} 0 R >>`),
    ...streams.map(stream => `<< /Length ${encoder.encode(`${stream}\n`).length} >>\nstream\n${stream}\nendstream`),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = ['0000000000 65535 f \n'];
  for (const [index, object] of objects.entries()) {
    offsets.push(`${String(encoder.encode(pdf).length).padStart(10, '0')} 00000 n \n`);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = encoder.encode(pdf).length;
  pdf += `xref\n0 ${offsets.length}\n${offsets.join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new File([pdf], 'Index proof.pdf', { type: 'application/pdf' });
}

// A drawn, indexed PNG of the sample workspace, rather than active SVG markup.
const mapPng = 'iVBORw0KGgoAAAANSUhEUgAAAaAAAAD4BAMAAABYsi9EAAAAMFBMVEX08+/T2M8gXFPf6uJZZV4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAANYbu8AAAEdklEQVR42u2cS5LjKhBFDx3MBTt4UevwgAHL1kADr6PiraBBc0XTA5B/VR1lufyT6xIK62OMOCIzzbWUhlbci6x/8WJFQAISkIAEJCABCUhAAhLQrYrxvGiRwJMPCUhAAhKQgAQkIAEJSEAL9dDa9FE62bfzAZfXCVTycf/thxrvq+J5U1AQkIAEJCABCUhAAhLQ0xbr1yqETgWd/zF6aLbF/65xuvcv1MvF5c//P8aH/m2c7vqC/2oGXX4rbAtIQAISkIAE9ARAGSiQSWRKgpQoFFImJShQEiWlRfOH1FpOiZLSvGRSyu00C1s8H6i0dQfA6DPGZxiL7zA+k+tB75fN+PN+w/t56TDezafx/kZ6qAPGNqsrroEVVzC1S7m7cMpX3PJ3rqCHxu7zs5js6tEMuHI1GExmWYuneujXedX3vSjJkaFLlOTm6XTKyzRZq16SI+V5GSl7x1nW4vk+ZHxuJGa2e5dxYBzGg++AjF9uJWNry7t5KXvzWdri8rBtcn0ZwYDJ5cRGLv1BgA8PiXbfa/ELoL2xG4Autf3OpJF2mUtyLAuyJbnTGF5fSzW05S2epVgbhpsvn6+24nBg8ODA1a2Fjxb7/Zi4umM8rdGDM93M5Ay3fApZUx8BCUhAAhIQuj+E7g9xp/tD8iEBCUhAAhKQgAQkIAEJSHpIekg+JCABCehnPXPKPbJONUJPNkLv8iEBCUhA0kPSQ9JDAhKQgDTb5k7/8YKyJJ9MsSpLUkFBQAKSHpIekh4S0FcltdxLSs2wSZlMIWfK5emRj5n6VLP3cz5V9viy3++u4MOPGKFx91qTucb1+5A5SSAzx6zrDQoJau5b9SWTv5Ee+UAfgmLq6PiCT0AxZk5dXaMPdRznrnUXJhk/Udgejz1m3sfBGsP2bvrlMGBa8qXBte11BgWDpj7SQ9JD0kPyIQEJaMU/1pekx8ueeoT+vOvxMgUFAQlIQNJD0kPSQwISkIAEJCABCUhAAhKQ9JD0kPTQi/8UbNwqLO18oJJkcgISkIAEJCABCejlgHwrpq33k6IYLQQbI5ZIsDHUYxYIECPEGCI2YCNYbLAQAzYGAsFGbAy1biDGQIxYdjWvpYf+0X/3IXfWYiHUHkSCrQcsoQIFAgEitm0F2+pYLMES2mdCPQD1SP3ItYDe3En/l5jcFOYXOwBsd+jDbntTK8AGGKjVNp+082AfOuhDhTl4Z9fdk35vD45OhxP84eBa3BkoRoiH1zMeX1wbj+s3pLjBwhQDcYMNu6o2DgDxcVGu76E/HJF+YAr7sZj6z8aE3jIB9cNTH8Ay9bvq/fYJwvZ2NrYDi9vMFjQFNg1nix1ggC3hA+g93OjraBNpwxCngcjO/23ssXFiALaxBwYLU5yG1uVt7G27AHEabHsjMg13+UJyS/7yIPAs5Vthe18G0NRHQAISkIDQ/SHdH9L9IQEJ6Oby4U0j9JzFvchaQUFAAhKQgNYpJ/TFqi9W+ZCABCQgAQlIQAISkICkh6SHpIfkQwISkIDuVv4CCGKACnGM4wYAAAAASUVORK5CYII=';

export function demoFiles() {
  return {
    field: textFile('Field notes.txt',
      'Field notes\n\nAether Drive / Demo workspace\n\n– Archive holds older materials.\n– Projects holds work in progress.\n– Reference holds material to keep nearby.\n\nThis is a real UTF-8 sample. Imports stay in this tab.\n'),
    proof: proofPdf(),
    map: new File([Uint8Array.from(atob(mapPng), byte => byte.charCodeAt(0))], 'Workspace map.png', { type: 'image/png' }),
    reading: textFile('Reading list.md', '# Reading list\n\n- Start with the Index proof.\n- Compare the workspace map with the folder structure.\n', 'text/markdown'),
    inventory: textFile('Studio inventory.csv', 'Item,Folder,Status\nIndex proof,Files,Draft\nWorkspace map,Files,Reference\nSession 01,Recordings,Archived\n', 'text/csv'),
  };
}
