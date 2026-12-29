import { createContext } from "react";

export type PageBreadcrumb = { label: string; href: string };
export const PageHeaderContext = createContext<PageBreadcrumb[]>([]);
