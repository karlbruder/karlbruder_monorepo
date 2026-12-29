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
  const parent = parents.at(-1);
  return <header className="page-header">
    {parents.length > 0 && <nav className="page-header-breadcrumbs" aria-label={t("breadcrumbs")}>
      <ol>{parents.map((item, index) => <li key={`${item.href}-${index}`}><Link to={item.href}>{item.label}</Link><span aria-hidden="true">›</span></li>)}<li aria-current="page">{currentLabel ?? title}</li></ol>
    </nav>}
    {parent && <Link className="page-header-back" to={parent.href}><span aria-hidden="true">←</span> {t("backTo", { destination: parent.label })}</Link>}
    <div className="page-header-content"><div>
      {eyebrow && <p className="page-header-eyebrow">{eyebrow}</p>}
      <h1 id={id}>{title}</h1>
      {children}
    </div>{action}</div>
  </header>;
}
