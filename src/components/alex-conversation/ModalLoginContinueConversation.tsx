import PasswordlessAccess from "@/components/auth/PasswordlessAccess";
/**
 * ModalLoginContinueConversation — Login prompt that appears inline
 * when authentication is needed to continue the booking flow.
 * Preserves conversation context.
 */

import { motion } from "framer-motion";
import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";

import { supabase } from "@/integrations/supabase/client";


interface Props {
  onAuthenticated?: (userId: string) => void;
  onDismiss?: () => void;
  contextMessage?: string;
}

export default function ModalLoginContinueConversation({ onAuthenticated, onDismiss, contextMessage }: Props) {
  return (
    <motion.div
      initial={{ y: 12, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      className="rounded-2xl border border-border/50 bg-card/90 backdrop-blur-sm p-4 space-y-3"
    >
      <div className="flex items-center gap-2">
        <LogIn className="h-4 w-4 text-primary" />
        <h4 className="text-sm font-semibold text-foreground">
          Connectez-vous pour continuer
        </h4>
      </div>

      {contextMessage && (
        <p className="text-xs text-muted-foreground">{contextMessage}</p>
      )}

      <PasswordlessAccess onSuccess={async () => {
        const { data } = await supabase.auth.getSession();
        if (data.session) onAuthenticated?.(data.session.user.id);
      }} />
      {onDismiss && <Button variant="ghost" onClick={onDismiss}>Fermer</Button>}
    </motion.div>
  );
}
