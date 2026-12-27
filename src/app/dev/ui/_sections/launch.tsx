'use client'

import { useState, type ReactNode } from 'react'
import { CouponStateView } from '@/components/launch/coupon-state'
import { MinuteChart } from '@/components/launch/minute-chart'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { CodeField } from '@/components/ui/code-field'
import { LiveCounter } from '@/components/ui/live-counter'
import { GallerySection, OnViolet, Row } from './gallery-section'
import { NOW, VALUES } from './launch-samples'
import {
  CARDS,
  CURVES,
  REDEEMED_AT,
  RESULTS,
  SampleCard,
  SampleResult,
  SampleScanner,
  SCANNERS,
  STATES,
} from './launch-states'

// /dev/ui · the launch (docs/02 §5.6.18, §5.7.8–§5.7.10, P6): coupon, scanner, results, live numbers. Sample copy is
// hard-coded here only (dev, 404 in production). Nothing here asks the server or the camera.

/** What happens when the volunteer scans the coupon while it is open */
function TurningCard() {
  const [used, setUsed] = useState(false)
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant="soft" size="md" onClick={() => setUsed(!used)}>
        {used ? 'Снова действителен' : 'Погасить'}
      </Button>
      <OnViolet className="w-full max-w-column">
        <SampleCard view={used ? 'redeemed' : 'active'} redeemedAt={REDEEMED_AT} turns={used} />
      </OnViolet>
    </div>
  )
}

/** `transform` makes the frame the screen of what covers the whole screen */
function Phone({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex w-80 max-w-full flex-col gap-2">
      <p className="text-small-strong text-muted">{name}</p>
      <div className="h-150 transform-gpu overflow-hidden rounded-card border border-line">{children}</div>
    </div>
  )
}

/** What a volunteer types when the camera does not read the coupon */
function TypedCoupon() {
  const [code, setCode] = useState('')
  return (
    <div className="max-w-column">
      <CodeField
        mask="coupon"
        label="Код купона"
        value={code}
        onValueChange={setCode}
        data-testid="sample-coupon-code"
      />
    </div>
  )
}

function Counters() {
  const [value, setValue] = useState(198)
  return (
    <>
      <Row>
        {[1, -1, 7, 902].map((by) => (
          <Button key={by} variant="soft" size="sm" onClick={() => setValue((n) => Math.max(n + by, 0))}>
            {by > 0 ? `+${by}` : by}
          </Button>
        ))}
      </Row>
      <Card className="grid gap-6 md:grid-cols-3">
        <LiveCounter value={value} label="Регистраций" aria-live="polite" />
        <LiveCounter value={value} suffix="из 300" label="Купонов выдано" />
        <LiveCounter value={null} label="Проверка купона, p95" suffix="мс" />
        <LiveCounter value={value} size="title-xl" label="погашено" />
      </Card>
      <OnViolet>
        <LiveCounter value={value} size="display-xl" label="зарегистрировались" onViolet />
      </OnViolet>
    </>
  )
}

export function LaunchSection() {
  const [results, setResults] = useState(false)
  return (
    <GallerySection id="launch" title="Запуск: купон, сканер, цифры">
      <h3 className="text-body-strong">CouponCard</h3>
      <TurningCard />
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(CARDS).map(([name, state]) => (
          <div key={name} className="flex min-w-0 flex-col gap-2">
            <p className="text-small-strong text-muted">{name}</p>
            <OnViolet className="flex grow flex-col">
              <SampleCard {...state} />
            </OnViolet>
          </div>
        ))}
      </div>

      <h3 className="text-body-strong">CouponStateView</h3>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {STATES.map((state) => (
          <div key={state} className="flex min-w-0 flex-col gap-2">
            <p className="text-small-strong text-muted">{state}</p>
            <OnViolet className="flex grow flex-col">
              <CouponStateView state={state} values={VALUES} headingLevel="h2" />
            </OnViolet>
          </div>
        ))}
      </div>

      <h3 className="text-body-strong">ScannerView mode=&quot;coupon&quot;</h3>
      <div className="flex flex-wrap gap-6">
        {Object.entries(SCANNERS).map(([name, scanner]) => (
          <Phone key={name} name={name}>
            <SampleScanner scanner={scanner} />
          </Phone>
        ))}
      </div>

      <h3 className="text-body-strong">CodeField mask=&quot;coupon&quot;</h3>
      <TypedCoupon />

      <h3 className="text-body-strong">ScanResult</h3>
      {/* each of them takes the focus, vibrates and is read out: only when asked for */}
      <Row>
        <Button variant="soft" size="md" aria-expanded={results} onClick={() => setResults(!results)}>
          {results ? 'Скрыть экраны' : 'Показать все экраны'}
        </Button>
      </Row>
      {results && (
        <div className="flex flex-wrap gap-6">
          {Object.entries(RESULTS).map(([name, result]) => (
            <Phone key={name} name={name}>
              <SampleResult result={result} />
            </Phone>
          ))}
        </div>
      )}

      <h3 className="text-body-strong">LiveCounter</h3>
      <Counters />

      <h3 className="text-body-strong">MinuteChart</h3>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {Object.entries(CURVES).map(([name, rows]) => (
          <Card key={name}>
            <MinuteChart rows={rows} now={NOW} />
          </Card>
        ))}
      </div>
    </GallerySection>
  )
}
