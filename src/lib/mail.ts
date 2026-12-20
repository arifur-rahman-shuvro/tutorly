/** Transactional email through Brevo (free: 300 emails/day, verify one sender address). Configure BREVO_API_KEY and MAIL_FROM. */
export function mailConfigured(): boolean {
  return !!process.env.BREVO_API_KEY && !!process.env.MAIL_FROM;
}

export async function sendMail(to: string, subject: string, text: string): Promise<boolean> {
  if (!mailConfigured()) return false;
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.BREVO_API_KEY!, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        sender: { email: process.env.MAIL_FROM, name: process.env.MAIL_FROM_NAME || "Tutorly" },
        to: [{ email: to }],
        subject,
        textContent: text,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
