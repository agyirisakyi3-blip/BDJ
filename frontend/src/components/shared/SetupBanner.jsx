import { isConfigured } from '../../api';
import { useApp } from '../../hooks/useApp';
import { translate } from '../../i18n';

export default function SetupBanner() {
  const { language } = useApp();
  const t = (key) => translate(language, key);
  if (isConfigured()) return null;

  return (
    <div className="banner warn">
      {t('setupRequired')}
    </div>
  );
}