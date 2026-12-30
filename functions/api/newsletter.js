import { FormError, handleForm, readEmail, sendEmail } from '../_lib/forms.js';

export const onRequestPost = (context) =>
  handleForm(context, async (data, env) => {
    const email = readEmail(data);
    if (data.consent !== true) {
      throw new FormError(400, 'Please agree to receive clinical and pharmaceutical updates.');
    }

    await sendEmail(env, {
      // Sign-ups share the general inbox unless a separate one is configured.
      inbox: env.NEWSLETTER_INBOX ? 'NEWSLETTER_INBOX' : 'CONTACT_INBOX',
      replyTo: email,
      subject: 'Newsletter sign-up from the website',
      text: [
        'Please add this address to the Clinical Bulletin mailing list.',
        '',
        `Email: ${email}`,
        'Consent: ticked "I consent to receive scientific bulletins"',
        `Received: ${new Date().toISOString()}`
      ].join('\n')
    });

    return {};
  });
