import { useContext, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PageHeaderContext, type PageBreadcrumb } from "@/components/page-header-context";
import "@/components/page-header.css";

type Props = {
  eyebrow?: string;
  title: string;
  id?: string;
  children?: ReactNode;
  action?: ReactNode;
  breadcrumbs?: PageBreadcrumb[];
  currentLabel?: string;
};

export function PageHeader({ eyebrow, title, id, children, action, breadcrumbs, currentLabel }: Props) {
  const inherited = useContext(PageHeaderContext);
  const parents = breadcrumbs ?? inherited;
  const { t } = useTranslation("navigation");
  return <header className="page-header">
    <div className="page-header-context">
      {parents.length > 0 ? <nav className="page-header-breadcrumbs" aria-label={t("breadcrumbs")}>
        <ol>{parents.map((item, index) => <li key={`${item.href}-${index}`}><Link to={item.href}>{item.label}</Link><span aria-hidden="true">›</span></li>)}<li aria-current="page">{currentLabel ?? title}</li></ol>
      </nav> : eyebrow && <p className="page-header-eyebrow">{eyebrow}</p>}
    </div>
    <div className="page-header-content"><div>
      <h1 id={id}>{title}</h1>
      {children}
    </div>{action}</div>
  </header>;
}
