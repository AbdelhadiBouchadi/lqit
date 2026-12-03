import { getTranslations } from 'next-intl/server';

import { AUTH_SIGN_IN_PATH } from '../../constants';
import { AuthSwitchLink } from '../auth-switch-link';
import { SignUpForm } from '../sign-up-form';

const SignUpView = async () => {
  const t = await getTranslations('auth.signUp');

  return (
    <div className="grid gap-4">
      <header className="grid gap-1.5">
        <p className="text-[13px] font-medium text-muted-foreground">
          {t('eyebrow')}
        </p>
        <h1 className="font-display text-[28px] leading-[1.1] font-semibold tracking-[-0.02em]">
          {t('title')}
        </h1>
        <p className="text-muted-foreground">{t('description')}</p>
      </header>
      <SignUpForm />
      <AuthSwitchLink
        question={t('hasAccount')}
        label={t('signInLink')}
        href={AUTH_SIGN_IN_PATH}
      />
    </div>
  );
};

export default SignUpView;
