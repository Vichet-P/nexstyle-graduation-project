import nodemailer from "nodemailer";

const localOnly = process.env.NEXSTYLE_LOCAL_INTEGRATIONS === "1" ||
  ["final-testing", "manual-testing"].includes(process.env.NEXSTYLE_ENV);
export const transporter = nodemailer.createTransport(localOnly ? { jsonTransport: true } : {
  service: "gmail",
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

export const sendResetCodeEmail = async (email, code) => {
  await transporter.sendMail({
    from: `"NexStyle" <${process.env.EMAIL_USER}>`,
    to: email,
    subject: "NexStyle Password Reset Code",
    html: `
      <div style="font-family: Arial, sans-serif; max-width:600px;">
        <h2>NexStyle Password Reset</h2>

        <p>
          We received a request to reset your password.
        </p>

        <div style="
          font-size:32px;
          font-weight:bold;
          letter-spacing:5px;
          margin:20px 0;
          color:#111;
        ">
          ${code}
        </div>

        <p>
          This code will expire in 10 minutes.
        </p>

        <p>
          If you did not request a password reset,
          please ignore this email.
        </p>
      </div>
    `,
  });
};
