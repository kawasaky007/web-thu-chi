import type { HandoverField } from "@/lib/allowance/validation";

export type AllowanceActionState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Partial<Record<HandoverField, string>>;
};

export const initialAllowanceActionState: AllowanceActionState = { status: "idle" };
