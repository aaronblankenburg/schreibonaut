import { h } from '../ui/dom';
import { back } from '../ui/router';

const NAME = 'Aaron Blankenburg';
const STREET = 'Mühligstr. 8';
const CITY = '04177 Leipzig';
const MAIL = 'aaron.blankenburg@gmail.com';

/** Impressum und Datenschutzerklärung – vom Startbildschirm und aus dem Elternbereich erreichbar. */
export function legal(root: HTMLElement) {
  const section = (title: string, ...c: (Node | string)[]) => h('section', { class: 'card' }, h('h3', {}, title), ...c);
  const p = (...c: (Node | string)[]) => h('p', {}, ...c);
  const mail = () => h('a', { href: `mailto:${MAIL}` }, MAIL);
  const address = () => p(NAME, h('br'), STREET, h('br'), CITY);

  root.append(h('div', { class: 'screen parents legal' },
    h('header', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'), h('h2', {}, 'Impressum & Datenschutz')),

    h('h2', { id: 'impressum' }, 'Impressum'),
    section('Angaben gemäß § 5 DDG', address()),
    section('Kontakt', p('E-Mail: ', mail())),
    section('Über dieses Angebot',
      p('Schreibonaut ist ein privates, kostenloses und werbefreies Projekt zum Üben von Buchstaben und Ziffern in der 1. Klasse.'),
      p('Die Reihenfolge der Buchstaben orientiert sich an der Fibel „PASSWORT LUPE“ (Westermann). Schreibonaut ist kein Angebot des Verlags, steht in keiner Verbindung zu ihm und wurde von ihm weder geprüft noch empfohlen. Markennamen gehören ihren jeweiligen Inhabern.'),
      p('Die App wird mit Sorgfalt gepflegt, aber ohne Gewähr bereitgestellt: Die Erkennung der Schrift kann sich irren und ersetzt weder Unterricht noch die Rückmeldung von Lehrkräften. Der Quelltext steht unter der MIT-Lizenz.')),

    h('h2', { id: 'datenschutz' }, 'Datenschutzerklärung'),
    section('Kurz gesagt',
      p('Schreibonaut verwendet keine Cookies, kein Tracking, keine Werbung und kein Benutzerkonto. Alles, was beim Üben entsteht, bleibt auf dem eigenen Gerät. Personenbezogene Daten fallen nur beim Abruf der App vom Server an.')),
    section('Verantwortlicher', address(), p('E-Mail: ', mail())),
    section('Abruf der App (Hosting)',
      p('Die App wird über GitHub Pages ausgeliefert, einen Dienst der GitHub Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA. Beim Abruf verarbeitet GitHub technisch notwendige Daten, insbesondere die IP-Adresse, Datum und Uhrzeit, die abgerufene Datei sowie Angaben zu Browser und Betriebssystem, und speichert sie in Server-Protokollen. Auf diese Protokolle habe ich keinen Zugriff.'),
      p('Rechtsgrundlage ist Art. 6 Abs. 1 Buchst. f DSGVO: Ohne diese Verarbeitung lässt sich die App nicht ausliefern, und sie dient der Sicherheit und Stabilität des Dienstes. Dabei können Daten in die USA übermittelt werden. GitHub ist nach dem EU-US Data Privacy Framework zertifiziert; für solche Unternehmen besteht ein Angemessenheitsbeschluss der EU-Kommission (Art. 45 DSGVO). Näheres steht in der Datenschutzerklärung von GitHub: ',
        h('a', { href: 'https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement', target: '_blank', rel: 'noopener noreferrer' }, 'GitHub General Privacy Statement'), '.'),
      p('Nach dem ersten Laden legt der Browser die App im Zwischenspeicher ab, damit sie auch ohne Internet funktioniert. Erneute Abrufe finden dann nur noch statt, um nach einer neuen Version zu sehen.')),
    section('Speicherung auf dem Gerät',
      p('Lernstand (Versuche, Fehlerarten, Sterne, Übungszeit je Tag), Einstellungen und die im Elternbereich aufgenommenen Lobsätze und Laute werden im lokalen Speicher des Browsers auf dem Gerät abgelegt. Diese Daten werden nicht an mich oder an Dritte übertragen; ich kann sie nicht einsehen.'),
      p('Im Elternbereich lassen sich Einstellungen (mit den Aufnahmen) und Lernstand als Datei exportieren, etwa für den Umzug auf ein anderes Gerät. Die Datei entsteht auf dem Gerät; wohin sie gespeichert oder an wen sie weitergegeben wird, entscheidet allein, wer sie exportiert.'),
      p('Die Speicherung ist unbedingt erforderlich, um die ausdrücklich gewünschte Funktion bereitzustellen (§ 25 Abs. 2 Nr. 2 TDDDG); eine Einwilligung ist deshalb nicht nötig. Löschen lassen sich die Daten jederzeit im Elternbereich unter „Fortschritt löschen“ oder über die Website-Daten in den Browser-Einstellungen.')),
    section('Mikrofon',
      p('Das Mikrofon wird nur verwendet, wenn im Elternbereich „Lob aufnehmen“ oder bei den Lauten „Aufnehmen“ angetippt und die Nachfrage des Browsers bestätigt wird. Eine Aufnahme dauert höchstens drei Sekunden, bleibt auf dem Gerät und lässt sich dort wieder löschen.')),
    section('Vorlesen',
      p('Zum Vorlesen der Aufgaben nutzt die App ausschließlich Stimmen, die der Browser als auf dem Gerät laufend ausweist. Stimmen, bei denen der Text zur Sprachausgabe an einen Online-Dienst gesendet würde, werden nicht verwendet.')),
    section('Kontakt per E-Mail',
      p('Wer mir schreibt, dessen Angaben (E-Mail-Adresse, Inhalt der Nachricht) verarbeite ich, um die Anfrage zu beantworten (Art. 6 Abs. 1 Buchst. f DSGVO), und lösche sie, sobald sie dafür nicht mehr gebraucht werden.')),
    section('Deine Rechte',
      p('Nach der DSGVO bestehen die Rechte auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch (Art. 15 bis 21 DSGVO). Eine Nachricht an die oben genannte Adresse genügt.'),
      p('Außerdem besteht ein Beschwerderecht bei einer Datenschutz-Aufsichtsbehörde, zum Beispiel bei der Sächsischen Datenschutz- und Transparenzbeauftragten, Maternistraße 17, 01067 Dresden.')),
    h('p', { class: 'muted' }, 'Stand: Dezember 2026'),
  ));
}
