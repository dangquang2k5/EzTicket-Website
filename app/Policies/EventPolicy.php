<?php

namespace App\Policies;

use App\Models\Event;
use App\Models\User;

class EventPolicy
{
    /**
     * Determine whether the user can view the event in management.
     */
    public function view(User $user, Event $event): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return $user->isOrganizer() && $user->id === $event->organizer_id;
    }

    /**
     * Determine whether the user can update the event.
     */
    public function update(User $user, Event $event): bool
    {
        if ($user->isAdmin()) {
            return $event->canBeEdited();
        }

        return $user->isOrganizer()
            && $user->id === $event->organizer_id
            && $event->canBeEdited();
    }

    /**
     * Determine whether the user can delete the event.
     */
    public function delete(User $user, Event $event): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        return $user->isOrganizer()
            && $user->id === $event->organizer_id;
    }

    /**
     * Determine whether the user can submit the event for approval.
     */
    public function submit(User $user, Event $event): bool
    {
        return $user->isOrganizer()
            && $user->id === $event->organizer_id;
    }

    /**
     * Determine whether the organizer can withdraw a pending submission back to draft.
     */
    public function withdraw(User $user, Event $event): bool
    {
        return $user->isOrganizer()
            && $user->id === $event->organizer_id
            && $event->isPending();
    }

    /**
     * Determine whether the user can approve the event.
     */
    public function approve(User $user, Event $event): bool
    {
        return $user->isAdmin() && $event->isPending();
    }

    /**
     * Determine whether the user can reject the event.
     */
    public function reject(User $user, Event $event): bool
    {
        return $user->isAdmin() && $event->isPending();
    }

    /**
     * Determine whether the user can cancel the event.
     */
    public function cancel(User $user, Event $event): bool
    {
        return $user->isAdmin()
            && ! $event->isCancelled()
            && (! $event->isDraft() || $event->hasOrders())
            && ! $event->hasEnded();
    }
}
