import { isIOS, isStandalone } from '../lib/storage';
import { Icon } from './Icon';

/** Instruktioner för att lägga till appen på hemskärmen i Safari på iPhone. */
export function InstallGuide() {
  if (isStandalone()) {
    return (
      <p className="notice notice-ok">
        <Icon name="check" size={18} /> Appen är installerad på hemskärmen.
      </p>
    );
  }
  return (
    <div className="install-guide">
      {!isIOS() && <p className="muted small">Instruktionerna gäller Safari på iPhone. I andra webbläsare finns ”Installera app” oftast i menyn.</p>}
      <ol className="steps">
        <li>
          <span className="step-no">1</span>
          <span>
            Öppna sidan i <strong>Safari</strong>.
          </span>
        </li>
        <li>
          <span className="step-no">2</span>
          <span>
            Tryck på <strong>Dela</strong> <Icon name="phoneShare" size={18} className="inline-icon" /> i verktygsfältet.
          </span>
        </li>
        <li>
          <span className="step-no">3</span>
          <span>
            Välj <strong>Lägg till på hemskärmen</strong> <Icon name="addSquare" size={18} className="inline-icon" />.
          </span>
        </li>
        <li>
          <span className="step-no">4</span>
          <span>
            Tryck på <strong>Lägg till</strong> och öppna Tidrapport från hemskärmen.
          </span>
        </li>
      </ol>
      <p className="muted small">Efter installationen fungerar appen helt utan internet, och dina uppgifter sparas tryggt på telefonen.</p>
    </div>
  );
}
