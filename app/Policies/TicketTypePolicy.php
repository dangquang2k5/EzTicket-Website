<?php

namespace App\Policies;

use App\Models\Event;
use App\Models\TicketType;
use App\Models\User;

class TicketTypePolicy
{
    /**
     * Determine whether the user can create ticket types for the event.
     */
    public function create(User $user, Event $event): bool
    {
        if ($user->isAdmin()) {
            return $event->canBeEdited();
        }

        return $user->isOrganizer()
            && $user->id === $event->organizer_id
            && $event->canBeEdited();
    }

    /**
     * Determine whether the user can update the ticket type.
     */
    public function update(User $user, TicketType $ticketType): bool
    {
        if ($ticketType->event === null || ! $ticketType->event->canBeEdited()) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        return $user->isOrganizer()
            && $user->id === $ticketType->event->organizer_id;
    }

    /**
     * Determine whether the user can delete the ticket type.
     */
    public function delete(User $user, TicketType $ticketType): bool
    {
        if ($ticketType->event === null || ! $ticketType->event->canBeEdited()) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        return $user->isOrganizer()
            && $user->id === $ticketType->event->organizer_id;
    }

    /**
     * Determine whether the user can pause or resume ticket type sales.
     */
    public function toggleSale(User $user, TicketType $ticketType): bool
    {
        $event = $ticketType->event;
        if ($event === null || $event->isCancelled() || $event->hasEnded()) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        return $user->isOrganizer()
            && $user->id === $event->organizer_id;
    }
}
