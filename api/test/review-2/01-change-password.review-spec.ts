import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from '../utils';
import { getCookie, loggedIn, PASSWORD } from '../auth/utils';

const NEW_PASSWORD = 'battery staple';

describe('Review 2 · 01 Change the password', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const login = (email: string, password: string) =>
    request(app.getHttpServer()).post('/auth/login').send({ email, password });

  it('401 without a session', async () => {
    await request(app.getHttpServer())
      .post('/auth/password')
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(401);
  });

  it('403 when the current password is wrong, and nothing changes', async () => {
    const { user, agent } = await loggedIn(app);
    await agent
      .post('/auth/password')
      .send({ currentPassword: 'wrong password', newPassword: NEW_PASSWORD })
      .expect(403);
    await login(user.email, PASSWORD).expect(200);
    await agent.get('/auth/me').expect(200);
  });

  it('400 when the new password is too short', async () => {
    const { agent } = await loggedIn(app);
    await agent
      .post('/auth/password')
      .send({ currentPassword: PASSWORD, newPassword: 'short' })
      .expect(400);
  });

  it('204: the new password works, the old one does not', async () => {
    const { user, agent } = await loggedIn(app);
    await agent
      .post('/auth/password')
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(204);
    await login(user.email, PASSWORD).expect(401);
    await login(user.email, NEW_PASSWORD).expect(200);
  });

  it('logs out everywhere: every session and refresh token of the user stops working', async () => {
    const { user, agent } = await loggedIn(app);

    // A second device: another session and a refresh token
    const phone = request.agent(app.getHttpServer());
    await phone
      .post('/auth/login')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const token = await phone
      .post('/auth/token')
      .send({ email: user.email, password: PASSWORD })
      .expect(200);
    const refresh = getCookie(token, 'refresh')!.value;

    const res = await agent
      .post('/auth/password')
      .send({ currentPassword: PASSWORD, newPassword: NEW_PASSWORD })
      .expect(204);

    // The sid cookie is cleared: Max-Age=0 or an Expires in the past (what res.clearCookie sends)
    const cleared = getCookie(res, 'sid');
    expect(
      cleared?.attrs.includes('max-age=0') ||
        cleared?.attrs.some((a) => a.startsWith('expires=thu, 01 jan 1970')),
    ).toBe(true);
    await agent.get('/auth/me').expect(401);
    await phone.get('/auth/me').expect(401);
    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', `refresh=${refresh}`)
      .expect(401);
  });
});
