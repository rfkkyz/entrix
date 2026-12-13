import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { env } from './env.js';
import { User, Role, Membership } from '../models/index.js';
import { sequelize } from './db.js';

export function isGoogleOAuthEnabled() {
  return Boolean(env.google.clientId && env.google.clientSecret);
}

// Daftarkan strategi Google OAuth hanya jika kredensial tersedia di .env
export function configurePassport() {
  if (!isGoogleOAuthEnabled()) {
    return passport;
  }

  passport.use(
    new GoogleStrategy(
      {
        clientID: env.google.clientId,
        clientSecret: env.google.clientSecret,
        callbackURL: env.google.callbackUrl,
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value?.toLowerCase();
          if (!email) {
            return done(new Error('Akun Google tidak menyertakan email.'));
          }

          let user = await User.findOne({ where: { google_id: profile.id } });
          if (!user) {
            user = await User.findOne({ where: { email } });
          }

          if (!user) {
            user = await sequelize.transaction(async (t) => {
              const createdUser = await User.create(
                {
                  name: profile.displayName || email.split('@')[0],
                  email,
                  google_id: profile.id,
                  email_verified_at: new Date(),
                  status: 'active',
                },
                { transaction: t }
              );

              const buyerRole = await Role.findOne({
                where: { code: 'buyer' },
                transaction: t,
              });

              if (buyerRole) {
                await Membership.create(
                  {
                    user_id: createdUser.id,
                    role_id: buyerRole.id,
                    tenant_id: null,
                    status: 'active',
                  },
                  { transaction: t, allowCrossTenant: true }
                );
              }

              return createdUser;
            });
          } else if (!user.google_id) {
            await user.update({ google_id: profile.id, email_verified_at: user.email_verified_at || new Date() });
          }

          return done(null, user);
        } catch (error) {
          return done(error);
        }
      }
    )
  );

  return passport;
}
