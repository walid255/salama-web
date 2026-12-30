import { FormError, handleForm, readEmail, readField, sendEmail } from '../_lib/forms.js';
import { INQUIRY_TYPES, SAFETY_INQUIRY_TYPE } from '../../src/data/formOptions.js';

const MAX_MESSAGE_LENGTH = 5000;

export const onRequestPost = (context) =>
  handleForm(context, async (data, env) => {
    const name = readField(data, 'name', 'Full name', { required: true });
    const email = readEmail(data);
    const phone = readField(data, 'phone', 'Phone', { required: true, max: 50 });
    const facility = readField(data, 'facilityName', 'Hospital / Institution');
    const cadre = readField(data, 'cadre', 'Professional cadre');
    const zone = readField(data, 'zone', 'Zonal hub');
    const inquiryType = readField(data, 'inquiryType', 'Inquiry category', { required: true });
    if (!INQUIRY_TYPES.includes(inquiryType)) {
      throw new FormError(400, 'Please choose an inquiry category from the list.');
    }

    const message = typeof data.message === 'string' ? data.message.trim() : '';
    if (!message) throw new FormError(400, 'Please fill in: Message.');
    if (message.length > MAX_MESSAGE_LENGTH) {
      throw new FormError(400, `Your message is too long (maximum ${MAX_MESSAGE_LENGTH} characters).`);
    }

    const isSafetyReport = inquiryType === SAFETY_INQUIRY_TYPE;
    const reference = `SP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    await sendEmail(env, {
      inbox: isSafetyReport ? 'SAFETY_INBOX' : 'CONTACT_INBOX',
      replyTo: email,
      subject: isSafetyReport
        ? `[URGENT] Side-effect report ${reference}`
        : `Website inquiry ${reference}: ${inquiryType}`,
      text: [
        `Reference: ${reference}`,
        `Received: ${new Date().toISOString()}`,
        `Category: ${inquiryType}`,
        '',
        `Name: ${name}`,
        `Email: ${email}`,
        `Phone / WhatsApp: ${phone}`,
        `Hospital / Institution: ${facility || 'Not given'}`,
        `Professional cadre: ${cadre || 'Not given'}`,
        `Zonal hub: ${zone || 'Not given'}`,
        '',
        'Message:',
        message
      ].join('\n')
    });

    return { reference };
  });
