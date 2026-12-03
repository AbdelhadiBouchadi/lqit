import { getTranslations } from 'next-intl/server';

import { AUTH_SIGN_UP_PATH } from '../../constants';
import { AuthSwitchLink } from '../auth-switch-link';
import { SignInForm } from '../sign-in-form';

const SignInView = async () => {
  const t = await getTranslations('auth.signIn');

  return (
    <div className="grid gap-4">
      <header className="grid gap-1.5">
        <h1 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.02em]">
          {t('title')}
        </h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </header>
      <SignInForm />
      <AuthSwitchLink
        question={t('noAccount')}
        label={t('signUpLink')}
        href={AUTH_SIGN_UP_PATH}
      />
    </div>
  );
};

export default SignInView;
