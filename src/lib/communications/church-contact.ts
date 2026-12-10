/** Communications number is the mobile contact. The office number is a separate work line. */
export const CHURCH_DIGITAL_CONTACT = {
  name: "SHANAH CITY",
  organization: "Shanah City Church",
  phoneDisplay: "+1 (662) 686-8894",
  phoneTel: "+16626868894",
  officeDisplay: "+1 (720) 278-3175",
  officeTel: "+17202783175",
  website: "https://shanahcity.org",
  email: "admin@shanahcity.org",
  fileName: "SHANAH-CITY.vcf",
  downloadPath: "/church-contact.vcf",
};

function foldVcardLine(line: string) {
  if (line.length <= 75) return line;
  let folded = line.slice(0, 75);
  for (let index = 75; index < line.length; index += 74) {
    folded += `\r\n ${line.slice(index, index + 74)}`;
  }
  return folded;
}

/** A vCard the person chooses to save. Nothing is written to a phone automatically. */
export function buildChurchContactVcard(photoBase64: string) {
  const photo = photoBase64.replace(/\s+/g, "");
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:;SHANAH CITY;;;",
    "FN:SHANAH CITY",
    "ORG:Shanah City Church",
    `TEL;TYPE=CELL:${CHURCH_DIGITAL_CONTACT.phoneTel}`,
    `TEL;TYPE=WORK:${CHURCH_DIGITAL_CONTACT.officeTel}`,
    `EMAIL;TYPE=INTERNET:${CHURCH_DIGITAL_CONTACT.email}`,
    `URL:${CHURCH_DIGITAL_CONTACT.website}`,
    "NOTE:Church text messages from this number appear under SHANAH CITY.",
  ];
  if (photo) lines.push(foldVcardLine(`PHOTO;ENCODING=b;TYPE=PNG:${photo}`));
  lines.push("END:VCARD");
  return `${lines.join("\r\n")}\r\n`;
}
