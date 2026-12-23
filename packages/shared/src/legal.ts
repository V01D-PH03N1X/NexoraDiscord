type Translate = (key: string, vars?: Record<string, string>) => string;

export interface LegalBlock {
  type: 'heading' | 'text' | 'item';
  text: string;
}

/**
 * Verlangen nach sofortigem Beginn (§ 357a Abs. 2, § 356 Abs. 5 BGB). Nur damit darf bei einem Widerruf
 * die genutzte Zeit berechnet werden. Checkbox vor dem Kauf und Vertragsbestätigung zeigen denselben Text.
 */
export const startConsent = (t: Translate): string =>
  t(
    'Ich verlange ausdrücklich, dass Premium sofort und damit vor Ablauf der Widerrufsfrist beginnt. Mir ist bekannt, dass ich bei einem Widerruf die bis dahin genutzte Zeit anteilig bezahle und dass mein Widerrufsrecht erlischt, sobald die Leistung vollständig erbracht ist.',
  );

/**
 * Widerrufsbelehrung und Muster-Widerrufsformular nach Anlage 1 und 2 zu Art. 246a EGBGB. Steht in den
 * AGB und in der Vertragsbestätigung per E-Mail. Der Wortlaut ist amtlich vorgegeben.
 */
export function withdrawalNotice(t: Translate, operator: string, url: string): LegalBlock[] {
  const h = (text: string): LegalBlock => ({ type: 'heading', text });
  const p = (text: string): LegalBlock => ({ type: 'text', text });
  const li = (text: string): LegalBlock => ({ type: 'item', text });
  return [
    h(t('Widerrufsrecht')),
    p(
      t(
        'Sie haben das Recht, binnen vierzehn Tagen ohne Angabe von Gründen diesen Vertrag zu widerrufen. Die Widerrufsfrist beträgt vierzehn Tage ab dem Tag des Vertragsabschlusses.',
      ),
    ),
    p(
      t(
        'Um Ihr Widerrufsrecht auszuüben, müssen Sie uns ({operator}) mittels einer eindeutigen Erklärung (z. B. ein mit der Post versandter Brief oder eine E-Mail) über Ihren Entschluss, diesen Vertrag zu widerrufen, informieren. Sie können dafür das beigefügte Muster-Widerrufsformular verwenden, das jedoch nicht vorgeschrieben ist.',
        { operator },
      ),
    ),
    p(
      t(
        'Sie können Ihr Widerrufsrecht auch online unter {url} ausüben. Wenn Sie diese Online-Funktion nutzen, übermitteln wir Ihnen auf einem dauerhaften Datenträger (z. B. durch eine E-Mail) unverzüglich eine Eingangsbestätigung mit Informationen zum Inhalt der Widerrufserklärung sowie dem Datum und der Uhrzeit ihres Eingangs.',
        { url },
      ),
    ),
    p(
      t(
        'Zur Wahrung der Widerrufsfrist reicht es aus, dass Sie die Mitteilung über die Ausübung des Widerrufsrechts vor Ablauf der Widerrufsfrist absenden.',
      ),
    ),
    h(t('Folgen des Widerrufs')),
    p(
      t(
        'Wenn Sie diesen Vertrag widerrufen, haben wir Ihnen alle Zahlungen, die wir von Ihnen erhalten haben, einschließlich der Lieferkosten (mit Ausnahme der zusätzlichen Kosten, die sich daraus ergeben, dass Sie eine andere Art der Lieferung als die von uns angebotene, günstigste Standardlieferung gewählt haben), unverzüglich und spätestens binnen vierzehn Tagen ab dem Tag zurückzuzahlen, an dem die Mitteilung über Ihren Widerruf dieses Vertrags bei uns eingegangen ist. Für diese Rückzahlung verwenden wir dasselbe Zahlungsmittel, das Sie bei der ursprünglichen Transaktion eingesetzt haben, es sei denn, mit Ihnen wurde ausdrücklich etwas anderes vereinbart; in keinem Fall werden Ihnen wegen dieser Rückzahlung Entgelte berechnet.',
      ),
    ),
    p(
      t(
        'Haben Sie verlangt, dass die Dienstleistungen während der Widerrufsfrist beginnen soll, so haben Sie uns einen angemessenen Betrag zu zahlen, der dem Anteil der bis zu dem Zeitpunkt, zu dem Sie uns von der Ausübung des Widerrufsrechts hinsichtlich dieses Vertrags unterrichten, bereits erbrachten Dienstleistungen im Vergleich zum Gesamtumfang der im Vertrag vorgesehenen Dienstleistungen entspricht.',
      ),
    ),
    h(t('Muster-Widerrufsformular')),
    p(
      t(
        '(Wenn Sie den Vertrag widerrufen wollen, dann füllen Sie bitte dieses Formular aus und senden Sie es zurück.)',
      ),
    ),
    li(t('An {operator}:', { operator })),
    li(
      t(
        'Hiermit widerrufe(n) ich/wir (*) den von mir/uns (*) abgeschlossenen Vertrag über die Erbringung der folgenden Dienstleistung (*)',
      ),
    ),
    li(t('Bestellt am (*)/erhalten am (*)')),
    li(t('Name des/der Verbraucher(s)')),
    li(t('Anschrift des/der Verbraucher(s)')),
    li(t('Unterschrift des/der Verbraucher(s) (nur bei Mitteilung auf Papier)')),
    li(t('Datum')),
    p(t('(*) Unzutreffendes streichen.')),
  ];
}
