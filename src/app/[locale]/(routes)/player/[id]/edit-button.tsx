'use client';

import EditPlayerForm from '@/app/[locale]/(routes)/player/[id]/player-form';
import {
  Content,
  Description,
  Header,
  Root,
  Title,
  Trigger,
} from '@/components/ui-custom/combo-modal';
import { Button } from '@/components/ui/button';
import { StatusInClub } from '@/server/zod/enums';
import { PlayerEditModel, PlayerModel } from '@/server/zod/players';
import { Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { FC, useState } from 'react';

const EditButton: FC<{
  player: Pick<PlayerModel, 'clubId'> & PlayerEditModel;
  status: StatusInClub | null;
  canEditRealname?: boolean;
  // FIXME drop isWide once the user page is redesigned and its edit button moves like the player page's
  isWide?: boolean;
  className?: string;
}> = ({ player, status, canEditRealname = true, isWide, className }) => {
  const t = useTranslations('Common');
  const [open, setOpen] = useState(false);
  return (
    <Root open={open} onOpenChange={setOpen}>
      <Trigger asChild>
        <Button
          variant={isWide ? 'secondary' : 'ghost'}
          size={isWide ? 'sm' : 'icon'}
          aria-label={isWide ? undefined : t('edit')}
          className={className}
        >
          <Pencil />
          {isWide && t('edit')}
        </Button>
      </Trigger>
      <Content>
        <Header>
          <Title />
          <Description />
        </Header>
        <EditPlayerForm
          {...{
            player,
            clubId: player.clubId,
            status,
            setOpen,
            canEditRealname,
          }}
        />
      </Content>
    </Root>
  );
};

export default EditButton;
