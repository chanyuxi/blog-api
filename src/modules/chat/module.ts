import { Module } from '@nestjs/common'

import { ChatController } from './controllers/chat'
import { ChatService } from './services/chat'

@Module({
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
