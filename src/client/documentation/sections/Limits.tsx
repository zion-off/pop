import { LIMITS } from '../../../shared/limits.ts';
import { Code, P, Section, Table } from '../blocks.tsx';

export function LimitsSection() {
  return (
    <Section id="limits" title="Limits">
      <Table
        head={['Item', 'Limit']}
        rows={[
          ['Channels', LIMITS.maxChannels],
          ['Active keys per channel', LIMITS.maxActiveKeysPerChannel],
          ['Open streams per key', LIMITS.maxListenersPerKey],
          ['Message body', `${LIMITS.message} characters`],
          ['Title', `${LIMITS.title} characters`],
          ['Link', `${LIMITS.url} characters`],
          ['Request body for send', '32 KB'],
          ['Push title and body', `${LIMITS.pushTitle} and ${LIMITS.pushMessage} characters`],
          ['Retention', `1 to ${LIMITS.maxRetentionDays} days per channel, 30 by default`],
          [<Code key="send">send</Code>, '30 requests a minute per key'],
          ['Reading and opening a stream', '120 requests a minute per key'],
          ['Bad keys and sign-in attempts', '10 a minute per address'],
        ]}
      />
      <P>
        A push cuts the title and body to the limits above. The stored message keeps the full text.
      </P>
    </Section>
  );
}
