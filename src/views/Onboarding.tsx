import { useState } from 'react';
import { DurationInput } from '../components/DurationInput';
import { Icon } from '../components/Icon';
import { InstallGuide } from '../components/InstallGuide';
import { AppMark } from '../components/AppMark';
import { requestPersistence } from '../lib/storage';
import { useStore } from '../state/store';

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { settings, actions } = useStore();
  const [step, setStep] = useState(0);
  const [userName, setUserName] = useState(settings.userName);
  const [companyName, setCompanyName] = useState(settings.companyName);
  const [minutes, setMinutes] = useState(settings.defaultMinutes);

  const finish = async () => {
    await actions.updateSettings({
      userName: userName.trim(),
      companyName: companyName.trim(),
      defaultMinutes: minutes > 0 ? minutes : settings.defaultMinutes,
      onboardingDone: true,
    });
    void requestPersistence();
    onDone();
  };

  return (
    <div className="onboarding" role="dialog" aria-modal="true" aria-label="Introduktion">
      <div className="onboarding-progress" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <span key={i} className={i <= step ? 'is-active' : ''} />
        ))}
      </div>
      <div className="onboarding-body" key={step}>
        {step === 0 && (
          <div className="onboarding-step">
            <AppMark size={88} />
            <h1>Välkommen till Tidrapport</h1>
            <p className="lead">Registrera dina arbetstimmar på några sekunder och skicka tidrapporten när det passar.</p>
            <ul className="feature-list">
              <li>
                <Icon name="clock" /> <span>Registrera en arbetsdag på under 30 sekunder</span>
              </li>
              <li>
                <Icon name="share" /> <span>Exportera som text, PDF eller Excel</span>
              </li>
              <li>
                <Icon name="shield" /> <span>Fungerar offline – all data stannar på din telefon</span>
              </li>
            </ul>
          </div>
        )}
        {step === 1 && (
          <div className="onboarding-step align-start">
            <h1>Om dig</h1>
            <p className="lead">Används i rapporternas sidhuvud. Du kan ändra allt senare.</p>
            <label className="field">
              <span className="label">Ditt namn</span>
              <input className="input" value={userName} onChange={(e) => setUserName(e.target.value)} autoComplete="name" autoCapitalize="words" placeholder="För- och efternamn" />
            </label>
            <label className="field">
              <span className="label">Företagsnamn (valfritt)</span>
              <input className="input" value={companyName} onChange={(e) => setCompanyName(e.target.value)} autoComplete="organization" />
            </label>
            <div className="field">
              <span className="label">Normal arbetsdag</span>
              <DurationInput value={minutes} onChange={setMinutes} />
            </div>
          </div>
        )}
        {step === 2 && (
          <div className="onboarding-step align-start">
            <h1>Lägg till på hemskärmen</h1>
            <p className="lead">Då öppnas Tidrapport i helskärm som en vanlig app och fungerar utan internet.</p>
            <InstallGuide />
          </div>
        )}
      </div>
      <div className="onboarding-actions">
        {step > 0 && (
          <button type="button" className="btn btn-ghost" onClick={() => setStep(step - 1)}>
            Tillbaka
          </button>
        )}
        {step < 2 ? (
          <button type="button" className="btn btn-primary btn-lg grow" onClick={() => setStep(step + 1)}>
            Fortsätt
          </button>
        ) : (
          <button type="button" className="btn btn-primary btn-lg grow" onClick={() => void finish()}>
            Kom igång
          </button>
        )}
      </div>
    </div>
  );
}
