const { Resend } = require('resend');

const sendEmail = async ({ to, subject, html }) => {
  const resend = new Resend(process.env.EMAIL_API_KEY);
  const { error } = await resend.emails.send({
    from: `bookmatcha <${process.env.EMAIL_USER}>`,
    to,
    subject,
    html
  });

  if (error) {
    console.error('Email failed to send:', error.name, error.message);
    throw new Error('Email failed to send');
  }
};

module.exports = sendEmail;
