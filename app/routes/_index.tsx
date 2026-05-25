import { json, type LoaderFunctionArgs, type MetaFunction } from '@remix-run/cloudflare';
import { ClientOnly } from 'remix-utils/client-only';
import { BaseChat } from '~/components/chat/BaseChat';
import { Chat } from '~/components/chat/Chat.client';
import { Header } from '~/components/header/Header.client';

export const meta: MetaFunction = () => {
  return [{ title: 'Elaric AI' }, { name: 'description', content: 'Elaric AI - Build amazing projects with AI' }];
};

export const loader = () => {
  return json({});
};

export default function Index() {
  return (
    <div className="flex flex-col h-full w-full relative">
      <ClientOnly fallback={
        <div className="h-[var(--header-height)] bg-transparent absolute top-0 left-0 right-0 z-50" />
      }>
        {() => <Header />}
      </ClientOnly>
      <ClientOnly fallback={<BaseChat />}>{() => <Chat />}</ClientOnly>
    </div>
  );
}
