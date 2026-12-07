import { expect, it, vi } from 'vitest';
import nodemailer from 'nodemailer';
import { getSetting, setSetting } from '../settings';
import { sendRenderedEmail } from './index';

vi.mock('../settings', () => ({ getSetting: vi.fn(), setSetting: vi.fn().mockResolvedValue(undefined) }));
vi.mock('nodemailer', () => ({ default: { createTransport: vi.fn() } }));
const message = {
  to: 'learner@example.test',
  subject: 'קבלה',
  text: 'התשלום התקבל',
  html: '<p lang="he" dir="rtl">התשלום התקבל</p>',
};

it('reports missing configuration without opening a transport', async () => {
  vi.mocked(getSetting).mockResolvedValue(null);
  expect(await sendRenderedEmail(message)).toEqual({ status: 'not_configured' });
  expect(nodemailer.createTransport).not.toHaveBeenCalled();
});

it('sends both rendered parts using the configured sender', async () => {
  const from = 'courses@example.test';
  vi.mocked(getSetting).mockResolvedValue({ host: 'localhost', port: 465, tls: 'implicit', from });
  const sendMail = vi.fn().mockResolvedValue({});
  vi.mocked(nodemailer.createTransport).mockReturnValue(
    Object.assign(Object.create(null), { sendMail }),
  );
  expect(await sendRenderedEmail(message)).toEqual({ status: 'sent' });
  expect(sendMail).toHaveBeenCalledWith({ from, ...message });
  expect(setSetting).toHaveBeenCalledWith('system.mail', { ok: true, at: expect.any(Number) });
});
