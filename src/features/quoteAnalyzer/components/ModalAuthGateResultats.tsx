import PasswordlessAccess from "@/components/auth/PasswordlessAccess";
/**
 * ModalAuthGateResultats — Blocking modal requiring login or signup before showing analysis.
 */

import { motion } from "framer-motion";
import { Lock, Sparkles } from "lucide-react";



import { Tabs } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";


interface Props {
  open: boolean;
  fileCount: number;
  onAuthSuccess: () => void;
}

export default function ModalAuthGateResultats({ open, fileCount, onAuthSuccess }: Props) {
  if (!open) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[110] flex items-end sm:items-center justify-center bg-background/80 backdrop-blur-md px-4 sm:px-6"
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        className="w-full max-w-md bg-card border border-border/60 rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 space-y-5"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-primary/15 flex items-center justify-center">
            <Lock className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Votre analyse est prête
            </h2>
            <p className="text-xs text-muted-foreground">
              {fileCount} soumission{fileCount > 1 ? "s" : ""} analysée{fileCount > 1 ? "s" : ""} · Connectez-vous pour la voir
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 flex gap-2 items-start">
          <Sparkles className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
          <p className="text-xs text-foreground">
            Sauvegardez votre analyse dans votre Passeport Maison et recevez le rapport complet.
          </p>
        </div>

        <PasswordlessAccess onSuccess={onAuthSuccess} />
      </motion.div>
    </motion.div>
  );
}
