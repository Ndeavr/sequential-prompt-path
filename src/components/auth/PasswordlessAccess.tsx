import LoginMagicLinkForm from "@/components/auth/LoginMagicLinkForm";
import PhoneOtpForm from "./PhoneOtpForm";

export default function PasswordlessAccess({ onSuccess }: { onSuccess?: () => void }) {
  return (
    <div className="space-y-4 max-h-[58dvh] overflow-y-auto">
      <LoginMagicLinkForm label="Courriel" ctaLabel="Recevoir mon lien" />
      <p className="text-center text-sm">ou par texto</p>
      <PhoneOtpForm onSuccess={onSuccess} />
    </div>
  );
}
