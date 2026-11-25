import { passwordStrength } from "@/utils/validation";
import { cn } from "@/utils/cn";

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const { score, label } = passwordStrength(password);
  const colors = ["bg-danger-500", "bg-danger-500", "bg-warning-500", "bg-success-500", "bg-success-600"];
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors", i < Math.max(1, score) ? colors[score] : "bg-navy-100")} />
        ))}
      </div>
      <p className="mt-1 text-xs text-navy-500">
        Password strength: <span className="font-medium text-navy-700">{label}</span>
      </p>
    </div>
  );
}
