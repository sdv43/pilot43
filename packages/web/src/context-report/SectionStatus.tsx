import { Button } from "../app/components/Button"
import { Loader } from "../app/components/Loader"
import s from "./report.module.css"

export function SectionStatus({
  isError,
  isLoading,
  onRetry,
}: {
  isError: boolean
  isLoading: boolean
  onRetry: () => void
}) {
  return (
    <div className={s.inlineStatus} role="status">
      {isError ? (
        <>
          <span>Could not load this section.</span>
          <Button size="small" variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </>
      ) : (
        <>
          <Loader height={20} width={20} />
          <span>{isLoading ? "Loading section…" : "Nothing to show"}</span>
        </>
      )}
    </div>
  )
}
