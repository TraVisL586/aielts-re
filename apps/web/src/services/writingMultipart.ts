export function writingImageMultipart(fields: object, image: File) {
  const boundary = `writing-${crypto.randomUUID()}`;
  const chunks: BlobPart[] = [];
  // Native FormData can normalize LF to CRLF, which changes prompt hashes and essay offsets.
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined)
      chunks.push(`--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n`, String(value), "\r\n");
  }
  const mime = ["image/png", "image/jpeg", "image/webp"].includes(image.type) ? image.type : "application/octet-stream";
  chunks.push(
    `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="task1-image"\r\nContent-Type: ${mime}\r\n\r\n`,
    image,
    `\r\n--${boundary}--\r\n`,
  );
  return { body: new Blob(chunks), headers: { "Content-Type": `multipart/form-data; boundary=${boundary}` } };
}
