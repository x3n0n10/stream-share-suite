import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

// Link to the alias editor with the given IP/username prefilled.
export default function AliasLink({ ip, className, children }) {
  const { t } = useTranslation();
  return (
    <Link to={`/aliases?ip=${encodeURIComponent(ip)}`} title={t("common.addAliasFor", { ip })} className={className}>
      {children}
    </Link>
  );
}
