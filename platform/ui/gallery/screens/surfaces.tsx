'use client';

import * as React from 'react';
import { Palette, Settings, Users } from 'lucide-react';
import {
  AreaTabs,
  Avatar,
  Badge,
  Button,
  ChoiceCard,
  Field,
  FieldGrid,
  FieldLabel,
  PageColumns,
  StatRow,
  StatTile,
  FactList,
  FindPill,
  Input,
  OptionTile,
  PageBar,
  PageBody,
  Panel,
  SettingRow,
  SettingRows,
  ServiceMark,
  Stage,
  Switch,
  TileGrid,
  WorkGroup,
  WorkRow,
  Workbench,
  art,
} from '@platform/ui';
import type { Locale } from '../lib/locales';

const L = (locale: Locale, en: string, he: string) => (locale === 'he' ? he : en);

/** The owner's working pieces: a page header, area tabs, panels and setting rows. */
export function Surfaces({ locale }: { locale: Locale }) {
  const [tile, setTile] = React.useState('look');
  const [person, setPerson] = React.useState('dana');
  const [find, setFind] = React.useState('');
  const people = [
    { id: 'dana', name: L(locale, 'Dana Levi', 'דנה לוי'), email: 'dana@example.com', role: L(locale, 'Learner', 'לומדת') },
    { id: 'maya', name: L(locale, 'Maya Cohen', 'מאיה כהן'), email: 'maya@example.com', role: L(locale, 'Owner', 'בעלים') },
    { id: 'noa', name: L(locale, 'Noa Bar', 'נועה בר'), email: 'noa@example.com', role: L(locale, 'Admin', 'מנהלת') },
  ];
  const current = people.find((p) => p.id === person)!;
  return (
    <div className="flex flex-col gap-10">
      <div className="overflow-hidden rounded-2xl bg-canvas ring-1 ring-line">
        <PageBar
          title={L(locale, 'Settings', 'הגדרות')}
          info={L(locale, 'Everything about your school, in one place.', 'כל מה שקשור לבית הספר, במקום אחד.')}
          actions={<Button variant="secondary">{L(locale, 'View the site', 'לאתר')}</Button>}
          level={2}
          className="static"
        />
        <PageBody>
          <AreaTabs
            label={L(locale, 'Settings sections', 'חלקי ההגדרות')}
            items={[
              { label: L(locale, 'Look', 'מראה'), href: '#look', icon: <Palette aria-hidden />, current: true },
              { label: L(locale, 'People', 'אנשים'), href: '#people', icon: <Users aria-hidden /> },
              { label: L(locale, 'Advanced', 'מתקדם'), href: '#advanced', icon: <Settings aria-hidden /> },
            ]}
          />
          <TileGrid>
            <OptionTile art={art.branding} title={L(locale, 'Look', 'מראה')} status={L(locale, 'Clay Studio · teal', 'סטודיו חימר · טורקיז')} tone="on" selected={tile === 'look'} onClick={() => setTile('look')} />
            <OptionTile art={art.email} title={L(locale, 'Email', 'מייל')} status={L(locale, 'Not connected', 'לא מחובר')} selected={tile === 'email'} onClick={() => setTile('email')} />
            <OptionTile art={art.payments} title={L(locale, 'Payments', 'תשלומים')} status={L(locale, 'Test mode', 'מצב בדיקה')} tone="warn" selected={tile === 'pay'} onClick={() => setTile('pay')} />
          </TileGrid>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <Panel art={art.branding} title={L(locale, 'Name and colour', 'שם וצבע')} info={L(locale, 'Shown on every page and in emails.', 'מופיעים בכל דף ובמיילים.')}>
              <SettingRows>
                <SettingRow label={L(locale, 'School name', 'שם בית הספר')} info={L(locale, 'At the top of every page.', 'בראש כל דף.')}>
                  <Input defaultValue={L(locale, 'Clay Studio', 'סטודיו חימר')} className="bg-field sm:max-w-sm" />
                </SettingRow>
                <SettingRow label={L(locale, 'Open sign-up', 'הרשמה פתוחה')} group hint={L(locale, 'Visitors create their own account.', 'מבקרים יוצרים חשבון בעצמם.')}>
                  <Switch defaultChecked aria-label={L(locale, 'Open sign-up', 'הרשמה פתוחה')} />
                </SettingRow>
              </SettingRows>
            </Panel>
            <Stage>
              <div className="flex w-full flex-col items-center gap-3 rounded-2xl bg-surface p-6 ring-1 ring-line">
                <img src={art.sprout} alt="" className="size-16" />
                <Button variant="primary">{L(locale, 'Buy the course', 'לקניית הקורס')}</Button>
              </div>
            </Stage>
          </div>
        </PageBody>
      </div>

      <div className="bg-canvas-contained rounded-2xl p-3 ring-1 ring-line sm:p-5">
        <Workbench
          list={
            <>
              <FindPill label={L(locale, 'Search people', 'חיפוש אנשים')} value={find} onValueChange={setFind} />
              <WorkGroup title={L(locale, 'People', 'אנשים')} count={people.length}>
                {people
                  .filter((p) => !find || p.name.toLowerCase().includes(find.toLowerCase()))
                  .map((p) => (
                    <WorkRow
                      key={p.id}
                      lead={<Avatar name={p.name} size="sm" decorative />}
                      title={p.name}
                      line={p.email}
                      end={<Badge>{p.role}</Badge>}
                      current={p.id === person}
                      onClick={() => setPerson(p.id)}
                    />
                  ))}
              </WorkGroup>
            </>
          }
        >
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-3">
              <Avatar name={current.name} />
              <div className="flex flex-col">
                <h3 className="text-lg font-semibold text-fg">{current.name}</h3>
                <span className="text-sm text-fg-3">{current.email}</span>
              </div>
            </div>
            <FactList
              items={[
                { label: L(locale, 'Role', 'תפקיד'), value: current.role },
                { label: L(locale, 'Joined', 'הצטרפות'), value: L(locale, 'Dec 1, 2026', '1 בדצמבר 2026') },
                { label: L(locale, 'Phone', 'טלפון'), value: '' },
              ]}
            />
          </div>
        </Workbench>
      </div>

      <div className="flex flex-col gap-4 rounded-2xl bg-canvas p-5 ring-1 ring-line">
        <div className="flex flex-wrap items-center gap-3">
          {(['stripe', 'grow', 'google', 'bunny', 'mux', 'cloudflare', 's3', 'smtp', 'local'] as const).map((service) => (
            <ServiceMark key={service} service={service} size="lg" />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <ServiceMark service="stripe" withName />
          <ServiceMark service="grow" withName />
          <ServiceMark service="google" size="sm" withName />
          <ServiceMark service="local" size="sm" withName name={L(locale, 'This server', 'השרת הזה')} />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl bg-canvas ring-1 ring-line">
        <PageBody>
          <StatRow>
            <StatTile art={art.payments} label={L(locale, 'Revenue', 'הכנסות')} detail={L(locale, 'This month', 'החודש')} value="$4,210" trend={{ label: '+12%', direction: 'up' }} />
            <StatTile art={art.ticket} label={L(locale, 'Paid orders', 'הזמנות ששולמו')} detail={L(locale, 'This month', 'החודש')} value="38" />
            <StatTile art={art.people} label={L(locale, 'New learners', 'לומדים חדשים')} detail={L(locale, 'This month', 'החודש')} value="51" />
            <StatTile art={art.unplugged} label={L(locale, 'Refunds', 'החזרים')} detail={L(locale, 'Waiting for you', 'ממתינים לטיפול')} value="2" tone="warning" />
          </StatRow>
          <Panel
            flush
            title={L(locale, 'People', 'אנשים')}
            count={people.length}
            action={<Button variant="secondary" size="sm">{L(locale, 'Export', 'ייצוא')}</Button>}
            toolbar={<FindPill label={L(locale, 'Search people', 'חיפוש אנשים')} value={find} onValueChange={setFind} />}
          >
            <ul className="divide-y divide-line">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={p.name} size="sm" decorative />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium text-fg">{p.name}</span>
                    <span className="truncate text-sm text-fg-3">{p.email}</span>
                  </span>
                  <Badge>{p.role}</Badge>
                </li>
              ))}
            </ul>
          </Panel>
          <PageColumns
            aside={
              <ChoiceCard
                mark={<ServiceMark service="grow" size="lg" decorative />}
                title="Grow"
                recommended={L(locale, 'Recommended', 'מומלץ')}
                state={<Badge tone="warning" dot>{L(locale, 'Sandbox', 'סביבת בדיקה')}</Badge>}
                line={L(locale, 'Cards, Bit and Apple Pay in shekels.', 'כרטיסי אשראי, ביט ו־Apple Pay בשקלים.')}
                footer={<Button variant="secondary" size="sm">{L(locale, 'Manage', 'ניהול')}</Button>}
              />
            }
          >
            <Panel
              art={art.branding}
              title={L(locale, 'Name and colour', 'שם וצבע')}
              footer={<Button variant="primary">{L(locale, 'Save', 'שמירה')}</Button>}
            >
              <FieldGrid>
                <Field>
                  <FieldLabel>{L(locale, 'School name', 'שם בית הספר')}</FieldLabel>
                  <Input defaultValue={L(locale, 'Clay Studio', 'סטודיו חימר')} />
                </Field>
                <Field>
                  <FieldLabel>{L(locale, 'Support email', 'מייל לתמיכה')}</FieldLabel>
                  <Input defaultValue="hello@example.com" dir="ltr" />
                </Field>
              </FieldGrid>
            </Panel>
          </PageColumns>
        </PageBody>
      </div>
    </div>
  );
}
