import { AppProvider } from "@/components/app/AppProvider";

import { ReadabilityProvider } from "@/components/app/ReadabilityProvider";
import { ThemeProvider } from "@/components/app/ThemeProvider";

import { AppShellProvider } from "@/components/app/AppShellContext";

import { AuthProvider } from "@/components/auth/AuthProvider";
import { HomeShortcutVisitTracker } from "@/components/home/HomeShortcutVisitTracker";

import { AppSidebar } from "@/components/app/AppSidebar";

import { MobileAppHeader } from "@/components/app/MobileAppHeader";

import { MobileMoreSheet } from "@/components/app/MobileMoreSheet";

import { MobileNav } from "@/components/app/MobileNav";

import { AppMain } from "@/components/app/AppMain";
import { AppRefreshBridge } from "@/components/app/AppRefreshBridge";
import { AppNotificationBadgeSync } from "@/components/app/AppNotificationBadgeSync";
import { NativeAppBoot } from "@/components/app/NativeAppBoot";
import { NativeStoryLinkHandler } from "@/components/app/NativeStoryLinkHandler";
import { DevotionMiniPlayer } from "@/components/devotions/DevotionMiniPlayer";
import { ShanahMediaFullPlayer } from "@/components/media/ShanahMediaFullPlayer";
import { ShanahMediaMiniPlayer } from "@/components/media/ShanahMediaMiniPlayer";
import { ShanahMediaPlayerProvider } from "@/components/media/ShanahMediaPlayerProvider";
import { SermonMiniPlayer } from "@/components/sermons/SermonMiniPlayer";
import { BackgroundPlaybackProvider } from "@/components/app/BackgroundPlaybackProvider";
import { DevotionPlayerProvider } from "@/components/devotions/DevotionPlayerProvider";
import { SermonPlayerProvider } from "@/components/sermons/SermonPlayerProvider";
import { TopBar } from "@/components/app/TopBar";
import { PremiumV4CinematicChrome } from "@/components/design/PremiumV4CinematicChrome";
import { AppMobileKeyboardDock } from "@/components/app/AppMobileKeyboardDock";



export function AppShell({ children }: { children: React.ReactNode }) {

  return (

    <AuthProvider>
      <HomeShortcutVisitTracker />

      <AppProvider>

        <ThemeProvider>
        <ReadabilityProvider>

        <AppShellProvider>
          <ShanahMediaPlayerProvider>
          <DevotionPlayerProvider>
          <SermonPlayerProvider>
          <BackgroundPlaybackProvider>

          <NativeAppBoot />
          <NativeStoryLinkHandler />
          <PremiumV4CinematicChrome />
          <AppRefreshBridge />
          <AppNotificationBadgeSync />
          <AppMobileKeyboardDock />

          <div className="min-h-screen bg-[var(--color-bg)]">

            <div className="app-desktop-topbar hidden lg:block">

              <TopBar />

            </div>

            <MobileAppHeader />



            <div className="app-shell-layout mx-auto flex max-w-7xl lg:mx-auto">

              <AppSidebar />

              <AppMain>{children}</AppMain>

            </div>



            <ShanahMediaMiniPlayer />
            <ShanahMediaFullPlayer />
            <DevotionMiniPlayer />
            <SermonMiniPlayer />
            <MobileNav />

            <MobileMoreSheet />

          </div>

          </BackgroundPlaybackProvider>
          </SermonPlayerProvider>
          </DevotionPlayerProvider>
          </ShanahMediaPlayerProvider>
        </AppShellProvider>

        </ReadabilityProvider>
        </ThemeProvider>

      </AppProvider>

    </AuthProvider>

  );

}


