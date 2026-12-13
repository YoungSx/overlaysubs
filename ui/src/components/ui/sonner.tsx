import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

/**
 * The shadcn toaster without `next-themes`: this window has no theme provider, and the app
 * follows the OS appearance, so "system" is always the right theme.
 */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="system"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          // The old window's toasts: the text color as background, red for errors, orange for warnings.
          "--normal-bg": "var(--foreground)",
          "--normal-text": "var(--background)",
          "--normal-border": "var(--foreground)",
          "--success-bg": "var(--foreground)",
          "--success-text": "var(--background)",
          "--success-border": "var(--foreground)",
          "--info-bg": "var(--foreground)",
          "--info-text": "var(--background)",
          "--info-border": "var(--foreground)",
          "--error-bg": "var(--destructive)",
          "--error-text": "#fff",
          "--error-border": "var(--destructive)",
          "--warning-bg": "var(--warning)",
          "--warning-text": "#fff",
          "--warning-border": "var(--warning)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
