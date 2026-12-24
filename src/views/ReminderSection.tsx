import { useState } from 'react';
import { Icon } from '../components/Icon';
import { useToast } from '../components/Toast';
import { disableReminders, enableReminders, reminderSupport, remindersConfigured, remindersOn, sendTestReminder } from '../lib/reminders';
import { useStore } from '../state/store';
import { Toggle } from './ExportView';

export function ReminderSection() {
  const { settings } = useStore();
  const toast = useToast();
  const [on, setOn] = useState(remindersOn);
  const [blocked, setBlocked] = useState(false);
  const [testing, setTesting] = useState(false);
  if (!remindersConfigured) return null;
  const support = reminderSupport();

  const change = async (next: boolean) => {
    setOn(next);
    setBlocked(false);
    if (!next) {
      const done = await disableReminders();
      toast(
        done
          ? { message: 'Påminnelsen är avstängd.', tone: 'success' }
          : { message: 'Påminnelsen stängs av helt nästa gång du öppnar appen med internet.', duration: 6000 },
      );
      return;
    }
    const result = await enableReminders(settings.workdays);
    setOn(remindersOn());
    if (result === 'denied') setBlocked(true);
    else if (result === 'failed') toast({ message: 'Det gick inte att slå på påminnelsen. Kontrollera internet och försök igen.', tone: 'error' });
    else toast({ message: 'Du får en påminnelse kl. 17.00 på dina arbetsdagar.', tone: 'success' });
  };

  const test = async () => {
    setTesting(true);
    const ok = await sendTestReminder();
    setTesting(false);
    toast(ok ? { message: 'Testnotisen är skickad.', tone: 'success' } : { message: 'Testnotisen kunde inte skickas. Slå av och på påminnelsen och försök igen.', tone: 'error' });
  };

  return (
    <section className="group">
      <h2 className="group-title">Påminnelse</h2>
      <div className="card stack">
        {support === 'ok' ? (
          <Toggle
            label="Påminn mig kl. 17.00"
            hint="På dina normala arbetsdagar, men inte på röda dagar."
            checked={on}
            onChange={(v) => void change(v)}
          />
        ) : (
          <p className="muted small">
            {support === 'needs-install'
              ? 'Öppna Tidrapport från hemskärmen för att kunna slå på påminnelser.'
              : 'Den här webbläsaren har inte stöd för notiser.'}
          </p>
        )}
        {blocked && (
          <p className="notice notice-warn" role="alert">
            Notiser är inte tillåtna. Öppna Inställningar på telefonen, välj Notiser och sedan Tidrapport, och slå på Tillåt notiser.
          </p>
        )}
        {support === 'ok' && on && (
          <button type="button" className="btn btn-secondary btn-block" disabled={testing} onClick={() => void test()}>
            <Icon name="message" /> {testing ? 'Skickar…' : 'Skicka en testnotis'}
          </button>
        )}
      </div>
    </section>
  );
}
