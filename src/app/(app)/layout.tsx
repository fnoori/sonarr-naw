import { Suspense } from "react";
import { Sidebar, TabBar } from "@/components/shell/sidebar";
import { PullToRefresh } from "@/components/shell/pull-to-refresh";
import { SignOutItem } from "@/components/shell/sign-out-item";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Sidebar
        footer={
          <Suspense fallback={null}>
            <SignOutItem />
          </Suspense>
        }
      />
      <PullToRefresh />
      <div className="ptr-content flex min-h-full flex-1 flex-col pb-[calc(var(--tab-bar)+var(--tab-bar-inset))] transition-[padding] duration-200 ease-out md:pb-0 md:pl-60 md:sidebar-collapsed:pl-[4.5rem]">
        {children}
      </div>
      <TabBar />
    </>
  );
}
