import PasswordlessAccess from "@/components/auth/PasswordlessAccess";
/**
 * ModalInlineAuth — Inline auth gate for Alex concierge.
 * Overlay, not redirect. "Ça prend 10 secondes."
 */

import { motion } from "framer-motion";
import { X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";



interface Props {
  onClose: () => void;
  onSuccess: () => void;
}

export default function ModalInlineAuth({ onClose, onSuccess }: Props) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm"
    >
      <motion.div
        initial={{ y: 100 }}
        animate={{ y: 0 }}
        exit={{ y: 100 }}
        className="w-full max-w-md bg-card rounded-t-2xl sm:rounded-2xl p-6 pb-8 shadow-2xl border border-border/50"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-foreground">
          Se connecter ou créer un compte
          </h3>
          <button onClick={onClose} className="h-8 w-8 rounded-lg bg-muted/50 flex items-center justify-center">
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>

        <PasswordlessAccess onSuccess={onSuccess} />
      </motion.div>
    </motion.div>
  );
}
