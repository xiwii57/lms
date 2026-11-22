"use client"

import * as React from "react"
import { ChevronDownIcon } from "lucide-react"
import { cn } from "@/lib/utils"

// ============================================================================
// Lightweight Accordion (tanpa dependency @radix-ui/react-accordion)
// ----------------------------------------------------------------------------
// API kompatibel dengan Radix-style:
//   <Accordion type="single" collapsible onValueChange={fn}>
//     <AccordionItem value="x">
//       <AccordionTrigger>Title</AccordionTrigger>
//       <AccordionContent>Content</AccordionContent>
//     </AccordionItem>
//   </Accordion>
// ============================================================================

interface AccordionContextValue {
  value: string
  onToggle: (itemValue: string) => void
}

const AccordionContext = React.createContext<AccordionContextValue | null>(null)

function Accordion({
  type = "single",
  collapsible = true,
  value: controlledValue,
  defaultValue,
  onValueChange,
  className,
  children,
  ...props
}: {
  type?: "single" | "multiple"
  collapsible?: boolean
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  className?: string
  children: React.ReactNode
} & Omit<React.HTMLAttributes<HTMLDivElement>, "onChange">) {
  const [internalValue, setInternalValue] = React.useState(defaultValue || "")
  const currentValue = controlledValue !== undefined ? controlledValue : internalValue

  const handleToggle = React.useCallback(
    (itemValue: string) => {
      const newValue = currentValue === itemValue && collapsible ? "" : itemValue
      if (controlledValue === undefined) {
        setInternalValue(newValue)
      }
      onValueChange?.(newValue)
    },
    [currentValue, controlledValue, collapsible, onValueChange],
  )

  return (
    <AccordionContext.Provider value={{ value: currentValue, onToggle: handleToggle }}>
      <div data-slot="accordion" className={cn("w-full", className)} {...props}>
        {children}
      </div>
    </AccordionContext.Provider>
  )
}

function AccordionItem({
  value,
  className,
  children,
  ...props
}: {
  value: string
  className?: string
  children: React.ReactNode
} & React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(AccordionContext)
  if (!ctx) {
    throw new Error("AccordionItem must be used within Accordion")
  }
  const isOpen = ctx.value === value

  return (
    <div
      data-slot="accordion-item"
      data-state={isOpen ? "open" : "closed"}
      className={cn("border-b last:border-b-0", className)}
      {...props}
    >
      {children}
    </div>
  )
}

function AccordionTrigger({
  className,
  children,
  onClick,
  ...props
}: React.HTMLAttributes<HTMLButtonElement>) {
  const ctx = React.useContext(AccordionContext)
  if (!ctx) {
    throw new Error("AccordionTrigger must be used within AccordionItem")
  }
  // Cari parent AccordionItem untuk dapat value
  // Karena kita tidak pakai AccordionItemContext, kita perlu pass value via dataset
  const triggerRef = React.useRef<HTMLButtonElement>(null)

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    // Cari parent accordion-item, ambil value dari dataset
    const item = triggerRef.current?.closest('[data-slot="accordion-item"]') as HTMLElement | null
    const itemValue = item?.getAttribute("data-value") || ""
    if (itemValue) {
      ctx.onToggle(itemValue)
    }
    onClick?.(e)
  }

  return (
    <div className="flex">
      <button
        ref={triggerRef}
        type="button"
        data-slot="accordion-trigger"
        aria-expanded={ctx.value !== ""}
        className={cn(
          "focus-visible:border-ring focus-visible:ring-ring/50 flex flex-1 items-start justify-between gap-4 rounded-md py-4 text-left text-sm font-medium transition-all outline-none hover:underline focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 [&[data-state=open]>svg]:rotate-180",
          className,
        )}
        onClick={handleClick}
        {...props}
      >
        {children}
        <ChevronDownIcon className="text-muted-foreground pointer-events-none size-4 shrink-0 translate-y-0.5 transition-transform duration-200" />
      </button>
    </div>
  )
}

function AccordionContent({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const ctx = React.useContext(AccordionContext)
  if (!ctx) {
    throw new Error("AccordionContent must be used within AccordionItem")
  }
  // Cek apakah parent item open
  const contentRef = React.useRef<HTMLDivElement>(null)
  const [isOpen, setIsOpen] = React.useState(false)

  React.useEffect(() => {
    const item = contentRef.current?.closest('[data-slot="accordion-item"]') as HTMLElement | null
    if (item) {
      const checkOpen = () => setIsOpen(item.getAttribute("data-state") === "open")
      checkOpen()
      // Observe attribute changes
      const observer = new MutationObserver(checkOpen)
      observer.observe(item, { attributes: true, attributeFilter: ["data-state"] })
      return () => observer.disconnect()
    }
  }, [])

  if (!isOpen) return null

  return (
    <div
      ref={contentRef}
      data-slot="accordion-content"
      className="overflow-hidden text-sm data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down"
      {...props}
    >
      <div className={cn("pt-0 pb-4", className)}>{children}</div>
    </div>
  )
}

export { Accordion, AccordionItem, AccordionTrigger, AccordionContent }
