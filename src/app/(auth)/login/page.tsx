import type { Metadata } from 'next';
import LoginForm from '@/components/auth/LoginForm/LoginForm';

export const metadata: Metadata = {
  title: 'ARCHIVE // SYS — Sign In',
  description: 'Sign in to the Bill of Shipping document control terminal.',
};

export default function LoginPage() {
  return <LoginForm />;
}
